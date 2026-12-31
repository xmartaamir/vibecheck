"""Exposed sensitive files. A finding needs status 200 AND content that
confirms the real file (not an SPA fallback page)."""
import re

from .common import make_finding, mask

# path, severity, title, content-confirmation regex, risk, fix steps
TARGETS = [
    ("/.env", "critical", "Exposed .env file",
     r"(?m)^[A-Z][A-Z0-9_]{2,}\s*=\s*\S+",
     "Your .env usually holds database passwords and API secret keys. Anyone can download it.",
     ["Block access to /.env at your server/host (return 404)",
      "Rotate every secret that was in the file - assume they are compromised",
      "Keep secrets in your host's environment-variable settings, not web-accessible files"]),
    ("/.git/HEAD", "critical", "Exposed .git repository",
     r"^ref:\s+refs/",
     "Attackers can reconstruct your full source code and history, including old secrets.",
     ["Block access to /.git/ at your server/host (return 404)",
      "Deploy without the .git folder",
      "Rotate any secrets that ever appeared in the repository history"]),
    ("/.git/config", "high", "Exposed .git/config",
     r"\[core\]|repositoryformatversion",
     "Reveals repository remotes and confirms the .git folder is downloadable.",
     ["Block access to /.git/ at your server/host (return 404)",
      "Deploy without the .git folder"]),
    ("/.svn/entries", "high", "Exposed .svn metadata",
     r"^\d+\s*$|svn://|http",
     "Version-control metadata can expose source code structure and history.",
     ["Block access to /.svn/ at your server/host", "Deploy without VCS folders"]),
    ("/config.php.bak", "high", "Exposed config backup file",
     r"<\?php|password|DB_",
     "Backup config files often contain database credentials in plain text.",
     ["Delete the backup file from the web root", "Rotate any credentials inside it"]),
    ("/wp-config.php.bak", "high", "Exposed wp-config backup",
     r"DB_PASSWORD|<\?php",
     "Contains your WordPress database credentials.",
     ["Delete the file from the web root", "Rotate the database password"]),
]


def _evidence(path, text):
    first = next((ln.strip() for ln in text.splitlines() if ln.strip()), "")
    key = first.split("=", 1)[0] if "=" in first else first[:40]
    return f"GET {path} returned 200; content starts: {mask(key) if '=' in first else key}…"


def check(ctx):
    findings = []
    for path, severity, title, pattern, risk, steps in TARGETS:
        resp = ctx.try_fetch(path)
        if resp and resp.status == 200 and re.search(pattern, resp.text):
            # SPA fallbacks return HTML; real files do not start with <!
            if resp.text.lstrip().lower().startswith(("<!doctype", "<html")):
                continue
            findings.append(make_finding(severity, title, _evidence(path, resp.text), risk, steps))
    return findings
