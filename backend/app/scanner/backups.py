"""Public backup/database dumps, content-confirmed."""
import re

from .common import make_finding

SQL_MARKERS = r"(CREATE TABLE|INSERT INTO|mysqldump|PostgreSQL database dump|DROP TABLE)"
TARGETS = [
    ("/backup.sql", "sql"), ("/db.sql", "sql"), ("/database.sql", "sql"),
    ("/dump.sql", "sql"), ("/backup.zip", "zip"), ("/site.zip", "zip"),
    ("/backup.tar.gz", "gzip"), ("/backup.gz", "gzip"),
]


def check(ctx):
    findings = []
    for path, kind in TARGETS:
        resp = ctx.try_fetch(path)
        if not resp or resp.status != 200 or not resp.body:
            continue
        confirmed = (
            (kind == "sql" and re.search(SQL_MARKERS, resp.text, re.I))
            or (kind == "zip" and resp.body[:2] == b"PK")
            or (kind == "gzip" and resp.body[:2] == b"\x1f\x8b")
        )
        if confirmed:
            findings.append(make_finding(
                "critical", f"Publicly downloadable backup: {path}",
                f"GET {path} returned 200 with confirmed {kind} backup content "
                f"({len(resp.body)} bytes)",
                "A full database/site backup can contain user data, password hashes and secrets.",
                [f"Delete {path} from the web root immediately",
                 "Store backups outside the web root or in private storage",
                 "Rotate passwords/secrets contained in the backup"]))
    return findings
