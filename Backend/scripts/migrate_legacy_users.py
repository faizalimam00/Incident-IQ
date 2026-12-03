#!/usr/bin/env python3
"""
Copy console accounts from `legacy_users` into the platform `users` table.

Runs now, ahead of the auth module, for one concrete reason: the cluster
"Add User" picker selects from `users`, and an empty picker makes cluster
management untestable. This populates it with the real people who already have
console access.

What it does *not* do is change how anyone logs in. `POST /api/auth/login` still
reads `legacy_users` and is untouched — both tables coexist until the auth pass
ships `/auth/login` and the legacy route is retired.

Password handling: the bcrypt hashes are copied verbatim, so nobody's password
changes. `must_change_password` is set on every migrated row, so the first login
through the *new* flow forces a reset onto the stronger Argon2 hashing the
platform stack uses. Copying a hash is not the same as endorsing it.

Role mapping:
    legacy 'SUPERADMIN'  -> role=SUPERADMIN, status=ACTIVE
    legacy 'USER'        -> role=NULL,       status=PENDING_APPROVAL

The second mapping is deliberate. A legacy "user" has no role in the new model,
and inventing one would hand out permissions nobody granted. They land in the
approval queue where a superadmin assigns a real role.

Usage:
    python -m scripts.migrate_legacy_users --dry-run
    python -m scripts.migrate_legacy_users
"""
from __future__ import annotations

import argparse
import sys
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import create_engine, text  # noqa: E402

from app.platform.core.config import settings  # noqa: E402

ROLE_MAP = {
    "SUPERADMIN": ("SUPERADMIN", "ACTIVE"),
    "USER": (None, "PENDING_APPROVAL"),
}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    engine = create_engine(settings.database_url)
    migrated = skipped = 0

    with engine.begin() as conn:
        org_id = conn.execute(
            text("SELECT id FROM organizations ORDER BY created_at LIMIT 1")
        ).scalar_one_or_none()
        if org_id is None:
            print("ERROR: no organization. Run backfill_policies_to_clusters first.",
                  file=sys.stderr)
            return 1

        rows = conn.execute(
            text("SELECT id, email, name, password_hash, role, created_at FROM legacy_users")
        ).mappings().all()
        print(f"  {len(rows)} legacy account(s)\n")

        for r in rows:
            exists = conn.execute(
                text("SELECT 1 FROM users WHERE lower(email) = lower(:e)"), {"e": r["email"]}
            ).first()
            if exists:
                print(f"  skip    {r['email']} (already in users)")
                skipped += 1
                continue

            role, status = ROLE_MAP.get(r["role"] or "USER", (None, "PENDING_APPROVAL"))
            conn.execute(
                text(
                    "INSERT INTO users (id, organization_id, email, full_name, "
                    "  password_hash, role, status, email_verified, "
                    "  must_change_password, created_at, updated_at) "
                    "VALUES (:id, :org, :email, :name, :pw, :role, :status, "
                    "  false, true, COALESCE(:created, now()), now())"
                ),
                {
                    "id": uuid.uuid4(),
                    "org": org_id,
                    "email": r["email"],
                    "name": r["name"],
                    "pw": r["password_hash"],
                    "role": role,
                    "status": status,
                    "created": r["created_at"],
                },
            )
            print(f"  migrate {r['email']:34} role={role or 'NULL':<12} status={status}")
            migrated += 1

        total = conn.execute(text("SELECT count(*) FROM users")).scalar_one()
        superadmins = conn.execute(
            text("SELECT count(*) FROM users WHERE role = 'SUPERADMIN' AND status = 'ACTIVE'")
        ).scalar_one()

        print(f"\n  migrated {migrated}   skipped {skipped}   users total {total}")
        print(f"  active superadmins  {superadmins}")

        if superadmins == 0:
            print(
                "\nWARNING: no active SUPERADMIN exists. Nobody will be able to "
                "approve access requests once the auth module ships — create one "
                "with scripts/create_admin.py before then.",
                file=sys.stderr,
            )

        if args.dry_run:
            print("\nDry run: rolling back.")
            conn.rollback()
            return 0

    print("\nDone. Legacy login is unchanged and still reads legacy_users.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
