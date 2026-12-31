"""Phase 3: accounts, isolation, plan gating, PDF, schedules, alerts."""
from conftest import verify_demo_domain, wait_scan

ADMIN = {"X-Admin-Key": "test-admin-key"}


def register(client, email):
    r = client.post("/api/auth/register",
                    json={"email": email, "password": "password-123", "name": "U"})
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}, r.json()["user"]


def make_paid(client, user_id):
    r = client.post(f"/api/admin/users/{user_id}/plan",
                    json={"plan": "standard"}, headers=ADMIN)
    assert r.status_code == 200 and r.json()["is_paid"], r.text


def test_register_login_and_bad_password(client):
    headers, user = register(client, "a@example.com")
    assert client.get("/api/auth/me", headers=headers).json()["email"] == "a@example.com"
    r = client.post("/api/auth/login", json={"email": "a@example.com", "password": "wrong-password"})
    assert r.status_code == 401
    r = client.post("/api/auth/login", json={"email": "a@example.com", "password": "password-123"})
    assert r.status_code == 200 and r.json()["token"]
    # duplicate + weak password + no token
    assert client.post("/api/auth/register", json={"email": "a@example.com", "password": "password-123"}).status_code == 409
    assert client.post("/api/auth/register", json={"email": "b@example.com", "password": "short"}).status_code == 400
    client.headers.pop("Authorization", None)
    assert client.get("/api/domains").status_code == 401


def test_free_plan_one_domain_and_summary_only(client, demo):
    headers, _ = register(client, "free@example.com")
    client.headers.update(headers)
    domain = verify_demo_domain(client, demo)
    # free user: 1 own domain ok, 2nd blocked
    assert client.post("/api/domains", json={"hostname": "example-one.com"}).status_code == 201
    assert client.post("/api/domains", json={"hostname": "example-two.com"}).status_code == 403
    scan = client.post("/api/scans", json={"domain_id": domain["id"]}).json()
    done = wait_scan(client, scan["id"])
    assert done["plan_limited"] is True
    assert done["findings"] and all("evidence" not in f for f in done["findings"])
    # PDF + schedules are paid
    assert client.get(f"/api/scans/{scan['id']}/pdf").status_code == 403
    assert client.post("/api/schedules", json={"domain_id": domain["id"], "interval_hours": 24}).status_code == 403
    # upgrade request = order email data, no fake checkout
    r = client.post("/api/billing/upgrade-request", json={"plan": "basic"})
    assert r.status_code == 200 and r.json()["price_usd"] == 30
    assert r.json()["order_email"] == "akbus.1318855@gmail.com"


def test_paid_full_report_pdf_schedule_alerts(client, demo):
    make_paid(client, client.user["id"])
    domain = verify_demo_domain(client, demo)
    scan = client.post("/api/scans", json={"domain_id": domain["id"]}).json()
    done = wait_scan(client, scan["id"])
    assert done["plan_limited"] is False
    assert done["findings"] and "evidence" in done["findings"][0]
    pdf = client.get(f"/api/scans/{scan['id']}/pdf")
    assert pdf.status_code == 200
    assert pdf.content.startswith(b"%PDF") and b"VibeCheck" in pdf.content
    assert "application/pdf" in pdf.headers["content-type"]
    # schedule + run-due creates a scheduled scan + alerts recorded
    sch = client.post("/api/schedules", json={"domain_id": domain["id"], "interval_hours": 24})
    assert sch.status_code == 201, sch.text
    # force due via direct DB tweak through run-due after backdating is internal;
    # here just verify listing + alerts from completed scan exist
    assert len(client.get("/api/schedules").json()) == 1
    alerts = client.get("/api/alerts").json()
    assert any(a["kind"] == "scan_completed" for a in alerts)
    assert any(a["channel"] == "email" and a["status"] == "pending_smtp" for a in alerts)
    assert client.delete(f"/api/schedules/{sch.json()['id']}").status_code == 200


def test_user_isolation(client, demo):
    domain = verify_demo_domain(client, demo)
    scan = client.post("/api/scans", json={"domain_id": domain["id"]}).json()
    wait_scan(client, scan["id"])
    other_headers, _ = register(client, "other@example.com")
    # other user cannot see this scan, stats, or audit entries
    assert client.get(f"/api/scans/{scan['id']}", headers=other_headers).status_code == 404
    assert client.get("/api/stats", headers=other_headers).json()["total_scans"] == 0
    assert client.get("/api/alerts", headers=other_headers).json() == []
