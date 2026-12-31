"""Ownership verification: DNS TXT or /.well-known/vibecheck.txt.
The HTTP fetch goes through the same SSRF-safe engine as scans."""
import dns.resolver

from .safe_engine import safe_fetch


def dns_txt_name(hostname):
    return f"_vibecheck.{hostname}"


def dns_txt_value(token):
    return f"vibecheck-verify={token}"


def resolve_txt(name):
    """Return list of TXT record strings. Mockable in tests."""
    answers = dns.resolver.resolve(name, "TXT", lifetime=10)
    records = []
    for rdata in answers:
        records.append(b"".join(rdata.strings).decode("utf-8", errors="replace"))
    return records


def verify_dns(domain):
    try:
        records = resolve_txt(dns_txt_name(domain.hostname))
    except Exception as exc:
        return False, f"DNS TXT lookup failed for {dns_txt_name(domain.hostname)}: {exc}"
    expected = dns_txt_value(domain.token)
    if any(r.strip() == expected for r in records):
        return True, "DNS TXT record matched"
    return False, (
        f"TXT record {expected!r} not found at {dns_txt_name(domain.hostname)} "
        "(DNS changes can take a while to propagate)"
    )


def verify_http(domain):
    try:
        resp = safe_fetch(domain.hostname, domain.scheme, domain.port,
                          "/.well-known/vibecheck.txt")
    except Exception as exc:
        return False, f"Could not fetch /.well-known/vibecheck.txt: {exc}"
    if resp.status != 200:
        return False, f"/.well-known/vibecheck.txt returned HTTP {resp.status}"
    if domain.token in resp.text:
        return True, "Well-known file contained the verification token"
    return False, "/.well-known/vibecheck.txt did not contain the verification token"
