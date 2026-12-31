"""RQ worker entry point: python worker.py (needs Redis + DATABASE_URL)."""
import redis
from rq import Queue, Worker

from app.config import settings
from app.db import init_db

if __name__ == "__main__":
    init_db()
    conn = redis.Redis.from_url(settings.redis_url)
    Worker([Queue(connection=conn)], connection=conn).work()
