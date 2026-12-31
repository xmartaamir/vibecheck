"""Exposed JavaScript source maps (referenced or common paths),
content-confirmed as JSON with a sources list."""
import json
import re
from urllib.parse import urljoin, urlparse

from .common import make_finding

COMMON = ["/app.js.map", "/main.js.map", "/index.js.map", "/bundle.js.map"]


def _confirmed(body):
    try:
        data = json.loads(body.decode("utf-8", errors="replace"))
    except (ValueError, UnicodeDecodeError):
        return False
    return isinstance(data, dict) and isinstance(data.get("sources"), list) and bool(data["sources"])


def check(ctx):
    candidates = list(COMMON)
    for js_path in ctx.linked_js_paths():
        resp = ctx.try_fetch(js_path)
        if resp and resp.status == 200:
            m = re.search(r"sourceMappingURL=([^\s'\"]+)", resp.text)
            if m:
                joined = urljoin(resp.url, m.group(1))
                parsed = urlparse(joined)
                if (parsed.hostname or "").lower() == ctx.hostname.lower() \
                        and parsed.path not in candidates:
                    candidates.append(parsed.path)
    findings = []
    for path in candidates:
        resp = ctx.try_fetch(path)
        if resp and resp.status == 200 and _confirmed(resp.body):
            findings.append(make_finding(
                "medium", f"Exposed JavaScript source map: {path}",
                f"GET {path} returned 200 with a valid source map (sources list present)",
                "Source maps reveal your original un-minified source code, comments and file structure.",
                ["Disable source-map generation for production builds, or",
                 "Block *.map files at your server/host (return 404)",
                 "Upload maps only to your error-tracking tool, not the public site"]))
    return findings
