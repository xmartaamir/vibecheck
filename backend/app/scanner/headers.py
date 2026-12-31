from .common import make_finding

CHECKS = [
    ("content-security-policy", "high", "Missing Content-Security-Policy header",
     "Without a CSP, injected scripts (XSS) can run freely in visitors' browsers.",
     ["Add a Content-Security-Policy header, starting with: default-src 'self'",
      "Allow only the script/style/image sources your site really uses",
      "Test every page, then tighten the policy (avoid 'unsafe-inline')"]),
    ("strict-transport-security", "medium", "Missing Strict-Transport-Security (HSTS) header",
     "Browsers may still connect over plain HTTP first, allowing downgrade/interception attacks.",
     ["Add header: Strict-Transport-Security: max-age=31536000; includeSubDomains",
      "Only enable it once HTTPS works on the whole domain"]),
    ("x-content-type-options", "low", "Missing X-Content-Type-Options header",
     "Browsers may sniff file types and execute uploaded files as scripts.",
     ["Add header: X-Content-Type-Options: nosniff"]),
    ("referrer-policy", "low", "Missing Referrer-Policy header",
     "Full page URLs (sometimes containing tokens) can leak to third-party sites.",
     ["Add header: Referrer-Policy: strict-origin-when-cross-origin"]),
    ("permissions-policy", "low", "Missing Permissions-Policy header",
     "Embedded content may use camera/microphone/location without restriction.",
     ["Add header: Permissions-Policy: camera=(), microphone=(), geolocation=()",
      "Re-enable only features your site actually uses"]),
]


def check(ctx):
    findings = []
    if not ctx.homepage:
        return findings
    for name, severity, title, risk, steps in CHECKS:
        if name == "strict-transport-security" and ctx.scheme != "https":
            continue  # TLS module reports plain HTTP itself
        if not ctx.homepage.header(name):
            findings.append(make_finding(
                severity, title, f"GET / response has no {name} header", risk, steps))
    csp = ctx.homepage.header("content-security-policy") or ""
    if not ctx.homepage.header("x-frame-options") and "frame-ancestors" not in csp.lower():
        findings.append(make_finding(
            "medium", "Missing clickjacking protection (X-Frame-Options / frame-ancestors)",
            "GET / response has neither X-Frame-Options nor CSP frame-ancestors",
            "Attackers can embed your site in a hidden frame and trick users into clicking (clickjacking).",
            ["Add header: X-Frame-Options: SAMEORIGIN",
             "Or add frame-ancestors 'self' to your Content-Security-Policy"]))
    return findings
