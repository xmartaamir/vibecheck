import importlib.util
import os
import sys
import tempfile
import threading
import time

# Env must be set before app imports (DATABASE_URL is read at engine creation).
_tmp = tempfile.mkdtemp(prefix="vibecheck-test-")
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["VIBECHECK_TEST_MODE"] = "1"
os.environ["DEMO_HOST"] = "127.0.0.1"
os.environ["VIBECHECK_INLINE_SCANS"] = "1"
os.environ["VIBECHECK_MIN_SCAN_INTERVAL"] = "0"
os.environ["VIBECHECK_MAX_SCANS_PER_HOUR"] = "1000"
os.environ["VIBECHECK_ADMIN_KEY"] = "test-admin-key"
os.environ["VIBECHECK_SECRET"] = "test-secret"

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import pytest
from fastapi.testclient import TestClient

from app.db import Base, engine, init_db
from app.main import app

# Load the demo site module from ../../demo/server.py
_demo_path = os.path.join(os.path.dirname(__file__), "..", "..", "demo", "server.py")
_spec = importlib.util.spec_from_file_location("demo_server", _demo_path)
demo_server = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(demo_server)


@pytest.fixture()
def client():
    Base.metadata.drop_all(bind=engine)
    init_db()
    with TestClient(app) as c:  # startup seeds the labelled demo domain
        r = c.post("/api/auth/register", json={"email": "tester@example.com", "password": "test-password-1", "name": "Tester"})
        assert r.status_code == 201, r.text
        c.headers["Authorization"] = f"Bearer {r.json()['token']}"
        c.user = r.json()["user"]
        # default test user is paid so Phase 1/2 full-report tests still apply;
        # free-plan behaviour is tested with fresh users in test_phase3.py
        c.post(f"/api/admin/users/{c.user['id']}/plan", json={"plan": "standard"},
               headers={"X-Admin-Key": "test-admin-key"})
        yield c


@pytest.fixture()
def demo():
    server = demo_server.make_server(0)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    yield {"port": port, "state": demo_server.STATE}
    server.shutdown()


def create_demo_domain(client, demo):
    resp = client.post("/api/domains", json={"hostname": f"127.0.0.1:{demo['port']}"})
    assert resp.status_code == 201, resp.text
    return resp.json()


def verify_demo_domain(client, demo):
    domain = create_demo_domain(client, demo)
    demo["state"]["token"] = domain["token"]
    resp = client.post(f"/api/domains/{domain['id']}/verify", json={"method": "http"})
    assert resp.status_code == 200, resp.text
    return resp.json()


def wait_scan(client, scan_id, timeout=30):
    deadline = time.time() + timeout
    while time.time() < deadline:
        data = client.get(f"/api/scans/{scan_id}").json()
        if data["status"] in ("done", "failed"):
            return data
        time.sleep(0.1)
    raise AssertionError(f"scan {scan_id} did not finish")
