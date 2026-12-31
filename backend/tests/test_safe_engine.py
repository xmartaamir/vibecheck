import pytest

from app import safe_engine
from app.safe_engine import BlockedError, safe_fetch


@pytest.mark.parametrize("ip", ["127.0.0.1", "10.0.0.5", "192.168.1.1",
                                "172.16.0.1", "169.254.169.254",
                                "169.254.1.1", "::1", "224.0.0.1", "0.0.0.0"])
def test_private_loopback_metadata_ips_blocked(ip):
    assert safe_engine.ip_is_blocked(ip) is True


def test_public_ip_not_blocked():
    assert safe_engine.ip_is_blocked("93.184.216.34") is False


def test_host_resolving_to_metadata_blocked(monkeypatch):
    monkeypatch.setattr(safe_engine, "resolve_host", lambda h: ["169.254.169.254"])
    with pytest.raises(BlockedError):
        safe_fetch("example.com", "https", 443, "/")


def test_host_with_one_private_ip_among_public_blocked(monkeypatch):
    # Fail closed: a private address hidden behind a public one still blocks.
    monkeypatch.setattr(safe_engine, "resolve_host",
                        lambda h: ["93.184.216.34", "10.0.0.1"])
    with pytest.raises(BlockedError):
        safe_fetch("example.com", "https", 443, "/")


def test_non_demo_loopback_blocked():
    # DEMO_HOST is 127.0.0.1 in tests; "localhost" is a different host.
    with pytest.raises(BlockedError):
        safe_fetch("localhost", "http", 8899, "/")


def test_write_methods_refused():
    with pytest.raises(BlockedError):
        safe_fetch("example.com", "https", 443, "/", method="POST")


def test_redirect_to_private_metadata_blocked(client, demo):
    with pytest.raises(BlockedError):
        safe_fetch("127.0.0.1", "http", demo["port"], "/redirect-private")


def test_redirect_same_host_followed(client, demo):
    resp = safe_fetch("127.0.0.1", "http", demo["port"], "/redirect-home")
    assert resp.status == 200
    assert "Weak Demo" in resp.text
