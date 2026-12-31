from .common import make_finding

EVIL_ORIGIN = "https://evil.example"


def check(ctx):
    findings = []
    resp = ctx.try_fetch("/", method="OPTIONS", headers={
        "Origin": EVIL_ORIGIN,
        "Access-Control-Request-Method": "GET",
    })
    if resp is None:
        return findings
    acao = (resp.header("access-control-allow-origin") or "").strip()
    acac = (resp.header("access-control-allow-credentials") or "").strip().lower()
    if acao == EVIL_ORIGIN or acao == "*":
        with_creds = acac == "true"
        severity = "critical" if (acao == EVIL_ORIGIN and with_creds) else \
            "high" if acao == EVIL_ORIGIN else "medium"
        findings.append(make_finding(
            severity,
            "CORS allows any website to read responses"
            + (" with credentials" if with_creds else ""),
            f"OPTIONS / with Origin {EVIL_ORIGIN} returned "
            f"Access-Control-Allow-Origin: {acao}"
            + (f", Access-Control-Allow-Credentials: {acac}" if acac else ""),
            "Any website a logged-in user visits can read your API responses"
            + (" using their cookies, effectively acting as them." if with_creds else "."),
            ["Only reflect origins from an explicit allowlist of your own domains",
             "Never combine Access-Control-Allow-Origin: * (or reflection) with credentials",
             "Remove CORS headers entirely if no cross-origin access is needed"]))
    return findings
