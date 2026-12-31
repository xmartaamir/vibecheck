import datetime as dt

from app import verification
from app.db import SessionLocal
from app.models import Domain
from conftest import create_demo_domain, verify_demo_domain, wait_scan


def test_health_and_empty_stats(client):
    health = client.get("/api/health").json()
    assert health == {"status": "ok", "test_mode": True}
    stats = client.get("/api/stats").json()
    assert stats["total_scans"] == 0
    assert stats["findings_found"] == 0
    assert stats["recent_scans"] == []
    assert stats["trend"] == []
    # Test-mode demo domain is seeded verified and labelled.
    domains = client.get("/api/domains").json()
    assert any(d["is_demo"] and d["verified"] for d in domains)


def test_domain_create_shape_and_token(client):
    resp = client.post("/api/domains", json={"hostname": "Example.COM"})
    assert resp.status_code == 201
    d = resp.json()
    assert d["hostname"] == "example.com"
    assert d["verified"] is False
    assert len(d["token"]) >= 32
    assert d["dns_txt"] == {"name": "_vibecheck.example.com",
                            "value": f"vibecheck-verify={d['token']}"}
    assert d["well_known"]["url"] == "https://example.com/.well-known/vibecheck.txt"
    assert d["well_known"]["content"] == d["token"]


def test_domain_create_rejects_scheme_ip_and_port(client):
    for bad in ["https://example.com", "example.com/path", "8.8.8.8", "example.com:8443"]:
        assert client.post("/api/domains", json={"hostname": bad}).status_code == 400


def test_dns_verify_with_mocked_resolver(client, monkeypatch):
    d = client.post("/api/domains", json={"hostname": "example.com"}).json()
    monkeypatch.setattr(verification, "resolve_txt",
                        lambda name: [f"vibecheck-verify={d['token']}"])
    resp = client.post(f"/api/domains/{d['id']}/verify", json={"method": "dns"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["verified"] is True
    assert body["expires_at"] is not None


def test_dns_verify_failure_is_400(client, monkeypatch):
    d = client.post("/api/domains", json={"hostname": "example.com"}).json()
    monkeypatch.setattr(verification, "resolve_txt", lambda name: ["something-else"])
    resp = client.post(f"/api/domains/{d['id']}/verify", json={"method": "dns"})
    assert resp.status_code == 400
    assert "not found" in resp.json()["detail"]


def test_http_verify_against_demo(client, demo):
    domain = verify_demo_domain(client, demo)
    assert domain["verified"] is True


def test_http_verify_wrong_token_is_400(client, demo):
    domain = create_demo_domain(client, demo)
    demo["state"]["token"] = "wrong-token"
    resp = client.post(f"/api/domains/{domain['id']}/verify", json={"method": "http"})
    assert resp.status_code == 400


def test_unverified_scan_is_403(client):
    d = client.post("/api/domains", json={"hostname": "example.com"}).json()
    resp = client.post("/api/scans", json={"domain_id": d["id"]})
    assert resp.status_code == 403


def test_expired_verification_scan_is_403(client, demo):
    domain = verify_demo_domain(client, demo)
    db = SessionLocal()
    row = db.get(Domain, domain["id"])
    row.verified_at = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=31)
    db.commit()
    db.close()
    listed = {d["id"]: d for d in client.get("/api/domains").json()}
    assert listed[domain["id"]]["verified"] is False
    assert client.post("/api/scans", json={"domain_id": domain["id"]}).status_code == 403


def test_audit_log_written(client, demo):
    domain = verify_demo_domain(client, demo)
    scan = client.post("/api/scans", json={"domain_id": domain["id"]}).json()
    wait_scan(client, scan["id"])
    events = [row["event"] for row in client.get("/api/audit-log").json()]
    for expected in ["domain_created", "verification_attempt",
                     "verification_success", "scan_created",
                     "scan_started", "scan_completed"]:
        assert expected in events
