import datetime as dt
import socket
import ssl

from ..config import settings
from ..safe_engine import validated_ips
from .common import make_finding


def get_tls_info(hostname, port):
    """Connect to a validated pinned IP with SNI=hostname; return cert info.
    Mockable in tests. Raises on failure."""
    ips = validated_ips(hostname)
    context = ssl.create_default_context()  # cert + hostname verification
    last = None
    for ip in ips:
        try:
            raw = socket.create_connection((ip, port), timeout=settings.connect_timeout)
        except OSError as exc:
            last = exc
            continue
        raw.settimeout(settings.read_timeout)
        with context.wrap_socket(raw, server_hostname=hostname) as tls:
            cert = tls.getpeercert()
            return {
                "protocol": tls.version(),
                "not_after": cert.get("notAfter"),
                "san": [v for k, v in cert.get("subjectAltName", []) if k == "DNS"],
            }
    raise OSError(f"Could not connect to {hostname}:{port}: {last}")


def _hostname_matches(hostname, san_list):
    for pattern in san_list:
        pattern = pattern.lower()
        if pattern == hostname:
            return True
        if pattern.startswith("*.") and hostname.endswith(pattern[1:]) \
                and hostname.count(".") == pattern.count("."):
            return True
    return False


def check(ctx):
    findings = []
    if ctx.scheme != "https":
        findings.append(make_finding(
            "high", "Site is served over plain HTTP (no TLS)",
            f"{ctx.hostname} was reached over http://, traffic is unencrypted",
            "Anyone on the network can read or modify traffic, including logins and cookies.",
            ["Enable HTTPS with a free certificate (e.g. Let's Encrypt) at your host",
             "Redirect all http:// traffic to https://",
             "Add the HSTS header once HTTPS works everywhere"]))
        return findings
    try:
        info = get_tls_info(ctx.hostname, ctx.port)
    except Exception as exc:
        findings.append(make_finding(
            "high", "TLS certificate problem",
            f"TLS handshake/verification failed: {exc}",
            "Visitors get browser warnings and traffic may not be properly encrypted.",
            ["Install a valid certificate for this exact hostname",
             "Check the certificate chain is complete at your host/CDN"]))
        return findings
    if info.get("san") and not _hostname_matches(ctx.hostname, info["san"]):
        findings.append(make_finding(
            "high", "TLS certificate does not match hostname",
            f"Certificate covers {', '.join(info['san'][:5])}, not {ctx.hostname}",
            "Browsers warn visitors the connection is not private.",
            ["Reissue the certificate including this hostname"]))
    if info.get("not_after"):
        try:
            expires = dt.datetime.strptime(info["not_after"], "%b %d %H:%M:%S %Y %Z") \
                .replace(tzinfo=dt.timezone.utc)
            days = (expires - dt.datetime.now(dt.timezone.utc)).days
            if days < 0:
                findings.append(make_finding(
                    "critical", "TLS certificate has expired",
                    f"Certificate expired on {expires.date().isoformat()}",
                    "Browsers block/warn visitors; the site looks broken and unsafe.",
                    ["Renew the certificate now and enable auto-renewal"]))
            elif days < 30:
                findings.append(make_finding(
                    "medium", "TLS certificate expires soon",
                    f"Certificate expires in {days} days ({expires.date().isoformat()})",
                    "If it lapses, browsers will warn/block your visitors.",
                    ["Renew the certificate and enable auto-renewal"]))
        except ValueError:
            pass
    if info.get("protocol") in ("TLSv1", "TLSv1.1", "SSLv3"):
        findings.append(make_finding(
            "medium", "Outdated TLS protocol in use",
            f"Negotiated protocol: {info['protocol']}",
            "Old TLS versions have known weaknesses and fail compliance checks.",
            ["Disable TLS below 1.2 at your host/CDN; prefer TLS 1.3"]))
    return findings
