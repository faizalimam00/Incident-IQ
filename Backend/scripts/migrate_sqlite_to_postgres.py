#!/usr/bin/env python3
"""
One-off data copy: SQLite (`pagerduty.db`) → PostgreSQL.

Part of the phase-0 cutover. Run this once, after `alembic upgrade head` and
before pointing traffic at the new database.

Design notes:

*   **Read-only on the source.** The SQLite file is never written to, so it
    remains a valid rollback target: if anything looks wrong afterwards, point
    `DATABASE_URL` back at SQLite and you have lost nothing.
*   **Refuses to run against non-empty tables** unless `--force` is passed.
    Running a copy twice would otherwise raise primary-key violations halfway
    through and leave a partially-populated table.
*   **Verifies counts per table** and exits non-zero on any mismatch. A silent
    partial copy of an incident table is exactly the failure that would not be
    noticed until someone went looking for an old incident.
*   **One transaction.** Either the whole domain lands or none of it does.

Usage:
    python -m scripts.migrate_sqlite_to_postgres --dry-run
    python -m scripts.migrate_sqlite_to_postgres
"""
from __future__ import annotations

import argparse
import sqlite3
import sys
from pathlib import Path

# Allow `python scripts/migrate_sqlite_to_postgres.py` as well as `-m`.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import create_engine, text  # noqa: E402

from app.platform.core.config import settings  # noqa: E402

DEFAULT_SQLITE = Path(__file__).resolve().parents[1] / "pagerduty.db"

# Ordered by foreign-key dependency: parents before children.
# (source table in SQLite, destination table in PostgreSQL, columns)
TABLES: list[tuple[str, str, tuple[str, ...]]] = [
    (
        "users",
        "legacy_users",
        ("id", "email", "password_hash", "name", "role", "created_at", "updated_at"),
    ),
    (
        "contacts",
        "contacts",
        (
            "id", "full_name", "email", "phone", "designation", "role", "status",
            "created_at", "updated_at",
        ),
    ),
    (
        "escalation_policies",
        "escalation_policies",
        (
            "id", "name", "description",
            "l1_phone", "l1_name", "l2_phone", "l2_name", "l3_phone", "l3_name",
            "twilio_from_number",
            "ring_timeout_sec", "dtmf_timeout_sec", "escalation_delay_sec",
            # Hash and last-4 are copied verbatim. Tokens are not re-issued, so
            # every Grafana webhook configured today keeps working untouched.
            "api_token_hash", "token_last4",
            "created_at", "updated_at",
        ),
    ),
    (
        "incidents",
        "incidents",
        (
            "id", "policy_id", "title", "description", "severity", "status",
            "current_level", "acknowledged_by", "ack_level", "ack_method",
            "payload_json", "created_at", "updated_at",
            "is_silenced", "silenced_at", "silenced_until", "silenced_by",
            "silence_reason", "unsilenced_at", "unsilenced_by",
        ),
    ),
    (
        "call_logs",
        "call_logs",
        ("id", "incident_id", "level", "to_number", "call_sid", "status", "digits", "created_at"),
    ),
]

# Columns SQLite stores as 0/1 that PostgreSQL needs as real booleans.
BOOLEAN_COLUMNS = {"is_silenced"}


def _coerce(column: str, value: object) -> object:
    if value is not None and column in BOOLEAN_COLUMNS:
        return bool(value)
    return value


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sqlite", type=Path, default=DEFAULT_SQLITE)
    parser.add_argument(
        "--dry-run", action="store_true", help="Report what would be copied, then roll back."
    )
    parser.add_argument(
        "--force", action="store_true", help="Copy even if destination tables are non-empty."
    )
    args = parser.parse_args()

    if not args.sqlite.exists():
        print(f"ERROR: SQLite source not found: {args.sqlite}", file=sys.stderr)
        return 1

    print(f"source : {args.sqlite}")
    print(f"target : {settings.database_url.split('@')[-1]}")
    print()

    src = sqlite3.connect(f"file:{args.sqlite}?mode=ro", uri=True)
    src.row_factory = sqlite3.Row

    engine = create_engine(settings.database_url)
    failures: list[str] = []

    with engine.begin() as conn:
        # Guard against a double run before writing anything.
        if not args.force:
            for _, dst_table, _ in TABLES:
                existing = conn.execute(text(f'SELECT count(*) FROM "{dst_table}"')).scalar_one()
                if existing:
                    print(
                        f"ERROR: {dst_table} already holds {existing} rows. "
                        f"Re-run with --force only if you intend to append.",
                        file=sys.stderr,
                    )
                    return 1

        for src_table, dst_table, columns in TABLES:
            rows = src.execute(f'SELECT * FROM "{src_table}"').fetchall()  # noqa: S608
            source_count = len(rows)

            if rows:
                col_list = ", ".join(f'"{c}"' for c in columns)
                placeholders = ", ".join(f":{c}" for c in columns)
                stmt = text(f'INSERT INTO "{dst_table}" ({col_list}) VALUES ({placeholders})')  # noqa: S608
                conn.execute(
                    stmt,
                    [{c: _coerce(c, row[c]) for c in columns} for row in rows],
                )

            copied = conn.execute(text(f'SELECT count(*) FROM "{dst_table}"')).scalar_one()
            ok = copied == source_count
            if not ok:
                failures.append(f"{src_table}: sqlite={source_count} postgres={copied}")
            print(f"  {'OK ' if ok else 'FAIL'}  {src_table:22} -> {dst_table:22} "
                  f"{source_count:>5} -> {copied:>5}")

        if failures:
            print("\nCount mismatch — rolling back:", file=sys.stderr)
            for line in failures:
                print(f"  {line}", file=sys.stderr)
            raise SystemExit(1)

        if args.dry_run:
            print("\nDry run: rolling back.")
            conn.rollback()
            return 0

    src.close()
    print("\nCopy complete and verified.")
    print("Next: python -m scripts.backfill_clusters")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
