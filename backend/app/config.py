"""Settings read from environment on each access (tests can override env).

Safe defaults: TEST MODE OFF. Test mode only ever relaxes the private-IP
block for the single configured demo host, and seeds that demo domain as
verified (labelled is_demo). Never enable it in production.
"""
import os


class Settings:
    @property
    def database_url(self):
        url = os.getenv(
            "DATABASE_URL",
            "postgresql+psycopg://vibecheck:vibecheck@localhost:5432/vibecheck",
        )
        # Render/Heroku-style URLs: postgres:// or postgresql:// without a
        # driver. Pin psycopg (the installed driver) explicitly.
        if url.startswith("postgres://"):
            url = "postgresql+psycopg://" + url[len("postgres://"):]
        elif url.startswith("postgresql://"):
            url = "postgresql+psycopg://" + url[len("postgresql://"):]
        return url

    @property
    def redis_url(self):
        return os.getenv("REDIS_URL", "redis://localhost:6379/0")

    @property
    def test_mode(self):
        return os.getenv("VIBECHECK_TEST_MODE", "0") == "1"

    @property
    def demo_host(self):
        """Demo hostname[:port]. Default is the compose service name."""
        return os.getenv("DEMO_HOST", "demo-site:8899").strip().lower()

    @property
    def demo_hostname(self):
        return self.demo_host.rsplit(":", 1)[0] if ":" in self.demo_host else self.demo_host

    @property
    def demo_port(self):
        if ":" in self.demo_host:
            try:
                return int(self.demo_host.rsplit(":", 1)[1])
            except ValueError:
                pass
        return 8899

    @property
    def inline_scans(self):
        return os.getenv("VIBECHECK_INLINE_SCANS", "0") == "1"

    @property
    def connect_timeout(self):
        return float(os.getenv("VIBECHECK_CONNECT_TIMEOUT", "5"))

    @property
    def read_timeout(self):
        return float(os.getenv("VIBECHECK_READ_TIMEOUT", "10"))

    @property
    def max_response_bytes(self):
        return int(os.getenv("VIBECHECK_MAX_BYTES", str(2 * 1024 * 1024)))

    @property
    def max_redirects(self):
        return int(os.getenv("VIBECHECK_MAX_REDIRECTS", "3"))

    @property
    def min_scan_interval_seconds(self):
        return float(os.getenv("VIBECHECK_MIN_SCAN_INTERVAL", "30"))

    @property
    def secret_key(self):
        return os.getenv("VIBECHECK_SECRET", "dev-only-change-me-vibecheck-secret")

    @property
    def admin_key(self):
        return os.getenv("VIBECHECK_ADMIN_KEY", "")

    @property
    def owner_email(self):
        return os.getenv("VIBECHECK_OWNER_EMAIL", "").strip().lower()

    @property
    def owner_password_hash(self):
        # Same owner password as every tool, stored only as a PBKDF2 hash
        # in this app's format: pbkdf2$<iters>$<salt_b64>$<dk_b64>
        return os.getenv("VIBECHECK_OWNER_PASSWORD_HASH", "").strip()

    @property
    def smtp_host(self):
        return os.getenv("SMTP_HOST", "")

    @property
    def max_scans_per_hour(self):
        return int(os.getenv("VIBECHECK_MAX_SCANS_PER_HOUR", "10"))


settings = Settings()
