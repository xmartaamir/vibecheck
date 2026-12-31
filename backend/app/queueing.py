"""Scan execution: Redis + RQ worker when Redis is reachable; otherwise a
documented inline fallback (background thread in the API process) so local
dev/tests work without Redis. Either way progress lives in the DB."""
import threading

from .config import settings
from .scanner.runner import run_scan


def enqueue_scan(scan_id):
    if not settings.inline_scans:
        try:
            import redis
            from rq import Queue
            conn = redis.Redis.from_url(settings.redis_url,
                                        socket_connect_timeout=1, socket_timeout=2)
            conn.ping()
            Queue(connection=conn).enqueue("app.scanner.runner.run_scan", scan_id)
            return "redis"
        except Exception:
            pass  # fall through to inline fallback
    threading.Thread(target=run_scan, args=(scan_id,), daemon=True).start()
    return "inline"
