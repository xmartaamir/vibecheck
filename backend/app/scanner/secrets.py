"""Leaked secrets in homepage HTML + same-host linked JS (capped).
Evidence is always masked. Publishable keys (pk_live/pk_test) and Supabase
anon keys are public by design and are NOT flagged."""
import base64
import json
import math
import re
from collections import Counter

from .common import make_finding, mask

PATTERNS = [
    ("AWS access key ID", "critical", re.compile(r"\b(AKIA[0-9A-Z]{16})\b")),
    ("Stripe secret key", "critical", re.compile(r"\b(sk_live_[A-Za-z0-9]{16,})\b")),
    ("Stripe test secret key", "high", re.compile(r"\b(sk_test_[A-Za-z0-9]{16,})\b")),
    ("GitHub token", "critical", re.compile(r"\b(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b")),
    ("Private key", "critical", re.compile(r"(-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)")),
    ("Slack token", "high", re.compile(r"\b(xox[baprs]-[A-Za-z0-9-]{10,})\b")),
    ("Google API key", "high", re.compile(r"\b(AIza[0-9A-Za-z_\-]{35})\b")),
]
GENERIC = re.compile(
    r"(?i)(?:api[_-]?key|secret|access[_-]?token)\s*[:=]\s*[\"']([A-Za-z0-9_\-]{24,})[\"']")
JWT = re.compile(r"\b(eyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+)\b")
PUBLISHABLE = re.compile(r"\b(pk_(?:live|test)_[A-Za-z0-9]{16,})\b")


def _entropy(s):
    counts = Counter(s)
    return -sum((c / len(s)) * math.log2(c / len(s)) for c in counts.values())


def _jwt_role(token):
    try:
        payload = token.split(".")[1]
        payload += "=" * (-len(payload) % 4)
        data = json.loads(base64.urlsafe_b64decode(payload))
        return data.get("role")
    except Exception:
        return None


def scan_text(text, source):
    findings, seen = [], set()

    def add(name, severity, value):
        if value in seen:
            return
        seen.add(value)
        findings.append(make_finding(
            severity, f"Leaked {name} in public code",
            f"{source} contains {mask(value)}",
            "Anyone viewing the page source can copy this secret and use your "
            "account/services as you.",
            ["Revoke/rotate this key immediately in the provider dashboard - assume it is compromised",
             "Move the secret to server-side environment variables; never ship it in browser code",
             "Call the provider from your backend instead of the browser"]))

    publishable = {m.group(1) for m in PUBLISHABLE.finditer(text)}
    for name, severity, pattern in PATTERNS:
        for m in pattern.finditer(text):
            add(name, severity, m.group(1))
    for m in JWT.finditer(text):
        role = _jwt_role(m.group(1))
        if role == "service_role":
            add("Supabase service_role key", "critical", m.group(1))
        # role == "anon" is public by design: not flagged.
    for m in GENERIC.finditer(text):
        value = m.group(1)
        if value in publishable or value in seen:
            continue
        if _entropy(value) >= 3.5:
            add("high-entropy API key/secret", "high", value)
    return findings


def check(ctx):
    findings = []
    if ctx.homepage and ctx.homepage.status == 200:
        findings += scan_text(ctx.homepage.text, "Homepage HTML")
    for path in ctx.linked_js_paths(cap=10):
        resp = ctx.try_fetch(path)
        if resp and resp.status == 200:
            findings += scan_text(resp.text, f"JavaScript file {path}")
    # Dedupe identical evidence across files.
    unique, seen = [], set()
    for f in findings:
        key = (f["title"], f["evidence"].split(" contains ")[-1])
        if key not in seen:
            seen.add(key)
            unique.append(f)
    return unique
