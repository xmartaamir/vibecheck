import base64
import datetime as dt
import json

from app.scanner import secrets as secrets_mod
from app.scanner import tls as tls_mod
from app.scanner.common import ScanContext
from app.scoring import compute_score, risk_band
from conftest import verify_demo_domain, wait_scan


def _jwt(role):
    def enc(obj):
        return base64.urlsafe_b64encode(json.dumps(obj).encode()).decode().rstrip("=")
    return f"{enc({'alg': 'HS256'})}.{enc({'role': role})}.FAKEsignature"


def test_score_formula():
    assert compute_score([]) == 100
    findings = [{"severity": s} for s in ["critical", "high", "medium", "low"]]
    assert compute_score(findings) == 100 - 25 - 15 - 8 - 3
    assert compute_score([{"severity": "critical"}] * 10) == 0  # floor
    assert risk_band(95) == "low" and risk_band(10) == "critical"


def test_secrets_masked_and_publishable_excluded():
    text = ('REDACTED_FAKE_STRIPE_KEY '
            'pk_live_FAKEFAKEFAKEFAKE1234567890 '
            'ghp_FAKEFAKEFAKEFAKEFAKE1234567890abcd')
    findings = secrets_mod.scan_text(text, "test")
    titles = [f["title"] for f in findings]
    assert any("Stripe secret" in t for t in titles)
    assert any("GitHub" in t for t in titles)
    for f in findings:
        assert "FAKEFAKE" not in f["evidence"]  # masked
        assert "••••" in f["evidence"]
    assert not any("pk_live" in f["evidence"] for f in findings)


def test_supabase_service_role_flagged_anon_ignored():
    findings = secrets_mod.scan_text(_jwt("service_role"), "test")
    assert any("service_role" in f["title"] for f in findings)
    assert secrets_mod.scan_text(_jwt("anon"), "test") == []


def test_tls_expiring_cert_flagged(monkeypatch):
    soon = dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=10)
    monkeypatch.setattr(tls_mod, "get_tls_info", lambda h, p: {
        "protocol": "TLSv1.3",
        "not_after": soon.strftime("%b %d %H:%M:%S %Y GMT"),
        "san": ["example.com"],
    })

    class FakeDomain:
        hostname, scheme, port = "example.com", "https", 443
    findings = tls_mod.check(ScanContext(domain=FakeDomain()))
    assert any("expires soon" in f["title"] for f in findings)


def test_tls_healthy_cert_no_findings(monkeypatch):
    later = dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=200)
    monkeypatch.setattr(tls_mod, "get_tls_info", lambda h, p: {
        "protocol": "TLSv1.3",
        "not_after": later.strftime("%b %d %H:%M:%S %Y GMT"),
        "san": ["example.com"],
    })

    class FakeDomain:
        hostname, scheme, port = "example.com", "https", 443
    assert tls_mod.check(ScanContext(domain=FakeDomain())) == []


def test_full_demo_scan_findings(client, demo):
    domain = verify_demo_domain(client, demo)
    resp = client.post("/api/scans", json={"domain_id": domain["id"]})
    assert resp.status_code == 201
    scan = wait_scan(client, resp.json()["id"])
    assert scan["status"] == "done", scan
    assert scan["progress"] == 100
    assert scan["current_step"] == "report"
    assert scan["disclaimer"]
    titles = " | ".join(f["title"] for f in scan["findings"])
    # headers / tls(http) / cookies / cors
    assert "Content-Security-Policy" in titles
    assert "plain HTTP" in titles
    assert "Cookie 'session'" in titles
    assert "CORS allows any website" in titles
    # exposed files / backups / source maps
    assert "Exposed .env" in titles
    assert "Exposed .git repository" in titles
    assert "backup: /backup.sql" in titles
    assert "source map" in titles
    # secrets, masked, publishable excluded
    assert "Stripe secret" in titles
    assert "GitHub token" in titles
    for f in scan["findings"]:
        assert "FAKEFAKEFAKE" not in f["evidence"]
        assert f["ai_fix_prompt"] and f["fix_steps"] and f["risk"]
    counts = scan["severity_counts"]
    assert sum(counts.values()) == len(scan["findings"])
    assert counts["critical"] >= 3
    expected = max(0, 100 - (counts["critical"] * 25 + counts["high"] * 15
                             + counts["medium"] * 8 + counts["low"] * 3))
    assert scan["score"] == expected
    # Stats reflect the real scan.
    stats = client.get("/api/stats").json()
    assert stats["total_scans"] == 1
    assert stats["findings_found"] == len(scan["findings"])
    assert stats["recent_scans"][0]["domain"] == "127.0.0.1"
    assert stats["trend"] and stats["trend"][0]["score"] == scan["score"]
    # Scan list endpoint.
    assert client.get("/api/scans").json()[0]["id"] == scan["id"]
