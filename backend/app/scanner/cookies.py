from .common import make_finding


def check(ctx):
    findings = []
    if not ctx.homepage:
        return findings
    for raw in ctx.homepage.headers_all("set-cookie"):
        name = raw.split("=", 1)[0].strip()
        lowered = raw.lower()
        missing = []
        if ctx.scheme == "https" and "secure" not in lowered:
            missing.append("Secure")
        if "httponly" not in lowered:
            missing.append("HttpOnly")
        if "samesite" not in lowered:
            missing.append("SameSite")
        if missing:
            severity = "medium" if "HttpOnly" in missing or "Secure" in missing else "low"
            findings.append(make_finding(
                severity,
                f"Cookie '{name}' is missing {', '.join(missing)}",
                f"Set-Cookie: {name}=•••• (flags present: "
                f"{', '.join(p.strip() for p in raw.split(';')[1:]) or 'none'})",
                "Without HttpOnly, injected scripts can steal the cookie; without "
                "Secure it can leak over HTTP; without SameSite it enables CSRF.",
                [f"Set the cookie with: {name}=<value>; Secure; HttpOnly; SameSite=Lax; Path=/",
                 "Use SameSite=Strict for sensitive session cookies if your flow allows it"]))
    return findings
