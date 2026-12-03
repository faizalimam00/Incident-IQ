#!/usr/bin/env python3
"""
Phase-2 backfill: turn every escalation policy into a cluster.

Each row in `escalation_policies` becomes (or fills in) a `clusters` row that
carries its token hash, L1/L2/L3 contacts and timeouts. Incidents are then
re-attributed to the cluster their policy became.

This is the step that makes cluster-first token resolution work. Until it runs,
`alert_routing.resolve_alert_target` falls back to the policy table and logs a
warning for every alert — so a missed policy is loud, not silent.

Safety properties:

*   **Idempotent.** A policy already linked to a cluster that carries its token
    hash is skipped. Re-running after a partial failure is safe.
*   **Reuses the phase-1 cluster.** Phase 1 created a `default` cluster and
    pointed policies at it. Rather than creating a duplicate, this fills that
    cluster in from its policy when it has no token of its own.
*   **Never copies plaintext.** Only `api_token_hash` / `token_last4` move
    across, so the existing Grafana tokens keep working untouched and are still
    unrecoverable.
*   **Verifies before committing** and rolls back on any mismatch.

Usage:
    python -m scripts.backfill_policies_to_clusters --dry-run
    python -m scripts.backfill_policies_to_clusters
"""
from __future__ import annotations

import argparse
import re
import sys
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import create_engine, text  # noqa: E402

from app.platform.core.config import settings  # noqa: E402


def _slugify(name: str, fallback: str) -> str:
    """Policy names are free text; cluster names are machine identifiers."""
    slug = re.sub(r"[^a-z0-9]+", "-", (name or "").lower()).strip("-")
    return slug[:80] or fallback


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    engine = create_engine(settings.database_url)
    created = adopted = skipped = 0

    with engine.begin() as conn:
        org_id = conn.execute(
            text("SELECT id FROM organizations ORDER BY created_at LIMIT 1")
        ).scalar_one_or_none()
        if org_id is None:
            org_id = uuid.uuid4()
            conn.execute(
                text(
                    "INSERT INTO organizations (id, name, slug, timezone, is_active) "
                    "VALUES (:id, 'IncidentIQ', 'default', 'UTC', true)"
                ),
                {"id": org_id},
            )
            print(f"  created organization  default ({org_id})")

        policies = conn.execute(
            text(
                "SELECT id, name, description, cluster_id, "
                "       l1_name, l1_phone, l2_name, l2_phone, l3_name, l3_phone, "
                "       twilio_from_number, ring_timeout_sec, dtmf_timeout_sec, "
                "       escalation_delay_sec, api_token_hash, token_last4 "
                "FROM escalation_policies ORDER BY created_at"
            )
        ).mappings().all()

        print(f"  {len(policies)} policy row(s) to migrate\n")

        for p in policies:
            chain = {
                "l1_name": p["l1_name"], "l1_phone": p["l1_phone"],
                "l2_name": p["l2_name"], "l2_phone": p["l2_phone"],
                "l3_name": p["l3_name"], "l3_phone": p["l3_phone"],
                "twilio_from_number": p["twilio_from_number"],
                # Legacy column names differ from the cluster's.
                "ringing_timeout_sec": p["ring_timeout_sec"] or 20,
                "keypad_timeout_sec": p["dtmf_timeout_sec"] or 8,
                "escalation_delay_sec": p["escalation_delay_sec"] or 60,
                "token_hash": p["api_token_hash"],
                "token_last4": p["token_last4"],
            }

            # 1. Already migrated?
            if p["cluster_id"]:
                existing = conn.execute(
                    text("SELECT id, name, token_hash FROM clusters WHERE id = :id"),
                    {"id": p["cluster_id"]},
                ).mappings().first()

                if existing and existing["token_hash"]:
                    print(f"  skip    {p['name']!r} -> cluster {existing['name']} (already carries a token)")
                    skipped += 1
                    continue

                if existing:
                    # 2. Adopt the phase-1 placeholder cluster.
                    conn.execute(
                        text(
                            "UPDATE clusters SET "
                            "  l1_name=:l1_name, l1_phone=:l1_phone, "
                            "  l2_name=:l2_name, l2_phone=:l2_phone, "
                            "  l3_name=:l3_name, l3_phone=:l3_phone, "
                            "  twilio_from_number=:twilio_from_number, "
                            "  ringing_timeout_sec=:ringing_timeout_sec, "
                            "  keypad_timeout_sec=:keypad_timeout_sec, "
                            "  escalation_delay_sec=:escalation_delay_sec, "
                            "  token_hash=:token_hash, token_last4=:token_last4, "
                            "  updated_at=now() "
                            "WHERE id=:id"
                        ),
                        {**chain, "id": existing["id"]},
                    )
                    print(f"  adopt   {p['name']!r} -> existing cluster {existing['name']!r}")
                    adopted += 1
                    continue

            # 3. Create a new cluster from this policy.
            cluster_id = uuid.uuid4()
            base = _slugify(p["name"], f"cluster-{str(p['id'])[:8]}")
            name = base
            suffix = 2
            while conn.execute(
                text("SELECT 1 FROM clusters WHERE name = :n"), {"n": name}
            ).first():
                name = f"{base}-{suffix}"
                suffix += 1

            conn.execute(
                text(
                    "INSERT INTO clusters (id, organization_id, name, display_name, "
                    "  description, status, l1_name, l1_phone, l2_name, l2_phone, "
                    "  l3_name, l3_phone, twilio_from_number, ringing_timeout_sec, "
                    "  keypad_timeout_sec, escalation_delay_sec, token_hash, token_last4) "
                    "VALUES (:id, :org, :name, :display, :description, 'active', "
                    "  :l1_name, :l1_phone, :l2_name, :l2_phone, :l3_name, :l3_phone, "
                    "  :twilio_from_number, :ringing_timeout_sec, :keypad_timeout_sec, "
                    "  :escalation_delay_sec, :token_hash, :token_last4)"
                ),
                {
                    **chain,
                    "id": cluster_id,
                    "org": org_id,
                    "name": name,
                    "display": p["name"] or name,
                    "description": p["description"],
                },
            )
            conn.execute(
                text("UPDATE escalation_policies SET cluster_id = :cid WHERE id = :pid"),
                {"cid": cluster_id, "pid": p["id"]},
            )
            print(f"  create  {p['name']!r} -> new cluster {name!r}")
            created += 1

        # --- re-attribute incidents to their policy's cluster ----------------
        incidents_updated = conn.execute(
            text(
                "UPDATE incidents AS i SET cluster_id = p.cluster_id "
                "FROM escalation_policies AS p "
                "WHERE i.policy_id = p.id AND p.cluster_id IS NOT NULL "
                "  AND (i.cluster_id IS NULL OR i.cluster_id <> p.cluster_id)"
            )
        ).rowcount

        print(f"\n  created {created}   adopted {adopted}   skipped {skipped}")
        print(f"  incidents re-attributed  {incidents_updated}")

        # --- verification ----------------------------------------------------
        unmigrated = conn.execute(
            text(
                "SELECT count(*) FROM escalation_policies p "
                "WHERE p.api_token_hash IS NOT NULL AND NOT EXISTS ("
                "  SELECT 1 FROM clusters c WHERE c.token_hash = p.api_token_hash)"
            )
        ).scalar_one()
        policy_nulls = conn.execute(
            text("SELECT count(*) FROM escalation_policies WHERE cluster_id IS NULL")
        ).scalar_one()
        incident_nulls = conn.execute(
            text(
                "SELECT count(*) FROM incidents "
                "WHERE cluster_id IS NULL AND policy_id IS NOT NULL"
            )
        ).scalar_one()
        unroutable = conn.execute(
            text(
                "SELECT count(*) FROM clusters "
                "WHERE token_hash IS NOT NULL AND l1_phone IS NULL"
            )
        ).scalar_one()

        print()
        print(f"  policy tokens with no cluster   {unmigrated}")
        print(f"  policies still NULL cluster     {policy_nulls}")
        print(f"  incidents still NULL cluster    {incident_nulls}")
        if unroutable:
            print(f"  WARNING: {unroutable} cluster(s) hold a token but have no L1 phone — "
                  f"alerts to them would fail at the first ring.")

        if unmigrated or policy_nulls or incident_nulls:
            print("\nBackfill incomplete — rolling back.", file=sys.stderr)
            raise SystemExit(1)

        if args.dry_run:
            print("\nDry run: rolling back.")
            conn.rollback()
            return 0

    print("\nBackfill complete and verified.")
    print("Every live Grafana token now resolves to a cluster; the policy")
    print("fallback in alert_routing should no longer log warnings.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
