"""SSRF-safe HTTP engine. Every outbound request VibeCheck makes (scans AND
HTTP ownership verification) goes through here. Rules:

- GET/HEAD/OPTIONS only.
- Exact hostname match with the expected (verified / being-verified) host.
  Redirects to any other host are refused; each redirect hop is revalidated.
- Resolve ALL A/AAAA records; if ANY resolved IP is private, loopback,
  link-local, reserved, multicast, unspecified, or the cloud metadata
  address 169.254.169.254, the request is blocked (fail closed, so a host
  cannot hide a private address behind a public one / DNS-rebind).
- IP pinning: we connect to a validated IP from that same resolution and
  send the original Host header; for HTTPS the TLS handshake uses SNI =
  hostname and full certificate hostname verification against the hostname
  (ssl default context, check_hostname=True) over the pinned-IP socket.
  So the address we checked is the address we talk to.
- Max 3 redirects, 5s connect / 10s read timeout, 2MB response cap.
- TEST MODE exception: only the single configured demo hostname may resolve
  to a private address (so the bundled weak demo site can be scanned).
  Default off; never enable in production.
"""
import http.client
import ipaddress
import socket
import ssl
from dataclasses import dataclass, field
from urllib.parse import urljoin, urlparse

from .config import settings

ALLOWED_METHODS = {"GET", "HEAD", "OPTIONS"}
METADATA_IP = ipaddress.ip_address("169.254.169.254")


class BlockedError(Exception):
    """Request refused by SSRF policy."""


class FetchError(Exception):
    """Network-level failure (DNS, connect, TLS, timeout)."""


@dataclass
class SafeResponse:
    status: int
    headers: list  # list[(name, value)] preserving repeats (Set-Cookie)
    body: bytes
    url: str
    truncated: bool = False

    def header(self, name, default=None):
        name = name.lower()
        for k, v in self.headers:
            if k.lower() == name:
                return v
        return default

    def headers_all(self, name):
        name = name.lower()
        return [v for k, v in self.headers if k.lower() == name]

    @property
    def text(self):
        return self.body.decode("utf-8", errors="replace")


def resolve_host(hostname):
    """Return list of IP strings for hostname (all A/AAAA). Mockable in tests."""
    try:
        ip = ipaddress.ip_address(hostname)
        return [str(ip)]
    except ValueError:
        pass
    try:
        infos = socket.getaddrinfo(hostname, None, proto=socket.IPPROTO_TCP)
    except socket.gaierror as exc:
        raise FetchError(f"DNS resolution failed for {hostname}: {exc}") from exc
    ips = []
    for info in infos:
        ip = info[4][0]
        if ip not in ips:
            ips.append(ip)
    if not ips:
        raise FetchError(f"DNS resolution returned no addresses for {hostname}")
    return ips


def ip_is_blocked(ip_str):
    ip = ipaddress.ip_address(ip_str)
    if ip == METADATA_IP:
        return True
    return (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_reserved
        or ip.is_multicast
        or ip.is_unspecified
        or not ip.is_global
    )


def validated_ips(hostname):
    """Resolve and validate every IP; return the pinned candidate list."""
    ips = resolve_host(hostname)
    demo_bypass = settings.test_mode and hostname.lower() == settings.demo_hostname
    if not demo_bypass:
        for ip in ips:
            if ip_is_blocked(ip):
                raise BlockedError(
                    f"{hostname} resolves to blocked address {ip} "
                    "(private/loopback/link-local/reserved/metadata)"
                )
    return ips


def _connect_pinned(hostname, scheme, port):
    """Connect to a validated pinned IP; TLS SNI + cert check vs hostname."""
    ips = validated_ips(hostname)
    last_exc = None
    for ip in ips:
        try:
            raw = socket.create_connection((ip, port), timeout=settings.connect_timeout)
        except OSError as exc:
            last_exc = exc
            continue
        raw.settimeout(settings.read_timeout)
        if scheme == "https":
            context = ssl.create_default_context()  # verify cert + hostname
            try:
                return context.wrap_socket(raw, server_hostname=hostname)
            except (ssl.SSLError, OSError) as exc:
                raw.close()
                raise FetchError(f"TLS handshake failed for {hostname}: {exc}") from exc
        return raw
    raise FetchError(f"Could not connect to {hostname}:{port}: {last_exc}")


def _single_request(method, scheme, hostname, port, path, extra_headers):
    sock = _connect_pinned(hostname, scheme, port)
    conn = http.client.HTTPConnection(hostname, port, timeout=settings.read_timeout)
    conn.sock = sock  # pinned socket; Host header below carries the hostname
    host_header = hostname if port in (80, 443) else f"{hostname}:{port}"
    headers = {
        "Host": host_header,
        "User-Agent": "VibeCheck/0.1 (+read-only security check)",
        "Accept": "*/*",
        "Connection": "close",
    }
    if extra_headers:
        headers.update(extra_headers)
    try:
        conn.request(method, path, headers=headers)
        resp = conn.getresponse()
        cap = settings.max_response_bytes
        if method == "HEAD":
            return resp.status, resp.getheaders(), b"", False
        # Read in chunks: some servers/proxies close a chunked body early.
        # Keep the real bytes received and flag truncation instead of
        # failing the whole scan (headers + partial body still checkable).
        chunks, total, truncated = [], 0, False
        try:
            while total <= cap:
                chunk = resp.read(min(65536, cap + 1 - total))
                if not chunk:
                    break
                chunks.append(chunk)
                total += len(chunk)
        except http.client.IncompleteRead as exc:
            if exc.partial:
                chunks.append(exc.partial)
                total += len(exc.partial)
            truncated = True
            if total == 0:
                raise
        body = b"".join(chunks)
        truncated = truncated or len(body) > cap
        return resp.status, resp.getheaders(), body[:cap], truncated
    except (OSError, http.client.HTTPException) as exc:
        raise FetchError(f"Request to {hostname}{path} failed: {exc}") from exc
    finally:
        conn.close()


def safe_fetch(expected_hostname, scheme, port, path="/", method="GET",
               headers=None, follow_redirects=True):
    """Fetch path on expected_hostname only. Redirects: same host only,
    max settings.max_redirects, host+IPs revalidated on every hop."""
    method = method.upper()
    if method not in ALLOWED_METHODS:
        raise BlockedError(f"Method {method} is not allowed (read-only scanner)")
    if scheme not in ("http", "https"):
        raise BlockedError(f"Scheme {scheme} is not allowed")
    expected_hostname = expected_hostname.lower()
    cur_scheme, cur_port, cur_path = scheme, port, path
    for hop in range(settings.max_redirects + 1):
        status, resp_headers, body, truncated = _single_request(
            method, cur_scheme, expected_hostname, cur_port, cur_path, headers
        )
        url = f"{cur_scheme}://{expected_hostname}:{cur_port}{cur_path}"
        location = next((v for k, v in resp_headers if k.lower() == "location"), None)
        if not (follow_redirects and status in (301, 302, 303, 307, 308) and location):
            return SafeResponse(status, resp_headers, body, url, truncated)
        if hop == settings.max_redirects:
            raise BlockedError(f"Too many redirects (>{settings.max_redirects})")
        target = urljoin(url, location)
        parsed = urlparse(target)
        if parsed.scheme not in ("http", "https"):
            raise BlockedError(f"Redirect to disallowed scheme {parsed.scheme}")
        if cur_scheme == "https" and parsed.scheme == "http":
            raise BlockedError("Redirect downgrades https to http")
        if (parsed.hostname or "").lower() != expected_hostname:
            raise BlockedError(
                f"Redirect to different host {parsed.hostname} refused "
                "(verified hostname only)"
            )
        cur_scheme = parsed.scheme
        cur_port = parsed.port or (443 if parsed.scheme == "https" else 80)
        cur_path = parsed.path or "/"
        if parsed.query:
            cur_path += "?" + parsed.query
        # Next loop iteration re-resolves + revalidates IPs for this hop.
    raise BlockedError("Too many redirects")  # pragma: no cover
