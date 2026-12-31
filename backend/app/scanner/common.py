"""Shared scanner context + finding factory. Each scanner module exposes
check(ctx) -> list[finding dict]."""
import re
from dataclasses import dataclass, field
from urllib.parse import urljoin, urlparse

from ..safe_engine import BlockedError, FetchError, safe_fetch


def mask(secret):
    secret = str(secret)
    return secret[:4] + "••••" if len(secret) > 4 else "••••"


def make_finding(severity, title, evidence, risk, fix_steps):
    steps = "\n".join(f"{i}. {s}" for i, s in enumerate(fix_steps, 1))
    prompt = (
        f"My website has this security problem found by VibeCheck: {title}. "
        f"Evidence (masked): {evidence}. Why it matters: {risk} "
        f"Please fix it in my code/hosting settings by doing exactly this:\n{steps}\n"
        "Explain each change in plain language, do not break existing features, "
        "and tell me how to verify the fix afterwards."
    )
    return {
        "severity": severity,
        "title": title,
        "evidence": evidence,
        "risk": risk,
        "fix_steps": list(fix_steps),
        "ai_fix_prompt": prompt,
    }


@dataclass
class ScanContext:
    domain: object  # models.Domain
    homepage: object = None  # SafeResponse for GET /
    _cache: dict = field(default_factory=dict)

    @property
    def hostname(self):
        return self.domain.hostname

    @property
    def scheme(self):
        return self.domain.scheme

    @property
    def port(self):
        return self.domain.port

    def fetch(self, path, method="GET", headers=None):
        """Safe-engine fetch, cached per (method, path, origin header)."""
        key = (method, path, (headers or {}).get("Origin"))
        if key not in self._cache:
            try:
                self._cache[key] = safe_fetch(
                    self.hostname, self.scheme, self.port, path,
                    method=method, headers=headers,
                )
            except (BlockedError, FetchError) as exc:
                self._cache[key] = exc
        result = self._cache[key]
        if isinstance(result, Exception):
            raise result
        return result

    def try_fetch(self, path, method="GET", headers=None):
        try:
            return self.fetch(path, method=method, headers=headers)
        except (BlockedError, FetchError):
            return None

    def linked_js_paths(self, cap=10):
        """Same-host <script src> paths from the homepage, capped."""
        if not self.homepage:
            return []
        paths = []
        for src in re.findall(r'<script[^>]+src=["\']([^"\']+)["\']',
                              self.homepage.text, re.I):
            joined = urljoin(self.homepage.url, src)
            parsed = urlparse(joined)
            if (parsed.hostname or "").lower() != self.hostname.lower():
                continue
            path = parsed.path or "/"
            if parsed.query:
                path += "?" + parsed.query
            if path not in paths:
                paths.append(path)
            if len(paths) >= cap:
                break
        return paths
