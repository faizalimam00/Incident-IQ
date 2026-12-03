#!/usr/bin/env python3
"""
Phase 1 backfill: create the initial cluster and populate `cluster_id`.

Today every escalation policy belongs to one effective tenant, so this creates
a single default cluster and attributes all existing policies (and, through
them, all existing incidents) to it. Splitting into "sng", "tira" and the rest
is then a matter of creating clusters and re-pointing individual policies —
which is ordinary data entry rather than another migration.

Safety properties:

*   **Idempotent.** Re-running only touches rows where `cluster_id IS NULL`, so
    a partial run can simply be re-run. The cluster itself is looked up by name
    before being created.
*   **Verifies before committing.** If any policy or incident would still be
    left NULL, the transaction rolls back and the script exits non-zero. A
    half-backfilled table is what turns phase 3 into a production incident.
*   **Incidents are backfilled from their policy**, matching how
    `escalation.trigger_incident` stamps new ones — so historical and new rows
    are attributed by the same rule.

Usage:
    python -m scripts.backfill_clusters --dry-run
    python -m scripts.backfill_clusters --cluster sng --display-name "SNG"
"""
from __future__ import annotations

import argparse
import sys
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import create_engine, text  # noqa: E402

from app.platform.core.config import settings  # noqa: E402

DEFAULT_ORG_SLUG = "default"
DEFAULT_ORG_NAME = "IncidentIQ"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cluster", default="default", help="Cluster machine name.")
    parser.add_argument("--display-name", default="Default Cluster")
    parser.add_argument("--org-slug", default=DEFAULT_ORG_SLUG)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    engine = create_engine(settings.database_url)

    with engine.begin() as conn:
        # --- organization (clusters hang off one) ---------------------------
        org_id = conn.execute(
            text("SELECT id FROM organizations WHERE slug = :slug"), {"slug": args.org_slug}
        ).scalar_one_or_none()

        if org_id is None:
            org_id = uuid.uuid4()
            conn.execute(
                text(
                    "INSERT INTO organizations (id, name, slug, timezone, is_active) "
                    "VALUES (:id, :name, :slug, 'UTC', true)"
                ),
                {"id": org_id, "name": DEFAULT_ORG_NAME, "slug": args.org_slug},
            )
            print(f"  created organization  {args.org_slug} ({org_id})")
        else:
            print(f"  found organization    {args.org_slug} ({org_id})")

        # --- cluster ---------------------------------------------------------
        cluster_id = conn.execute(
            text("SELECT id FROM clusters WHERE name = :name"), {"name": args.cluster}
        ).scalar_one_or_none()

        if cluster_id is None:
            cluster_id = uuid.uuid4()
            conn.execute(
                text(
                    "INSERT INTO clusters (id, organization_id, name, display_name, status) "
                    "VALUES (:id, :org, :name, :display, 'active')"
                ),
                {
                    "id": cluster_id,
                    "org": org_id,
                    "name": args.cluster,
                    "display": args.display_name,
                },
            )
            print(f"  created cluster       {args.cluster} ({cluster_id})")
        else:
            print(f"  found cluster         {args.cluster} ({cluster_id})")

        # --- backfill policies ----------------------------------------------
        policies_updated = conn.execute(
            text("UPDATE escalation_policies SET cluster_id = :cid WHERE cluster_id IS NULL"),
            {"cid": cluster_id},
        ).rowcount

        # --- backfill incidents from their policy ----------------------------
        # Deliberately sourced from the policy rather than set to the default
        # cluster directly, so this stays correct once policies are split
        # across several clusters and the script is re-run.
        incidents_updated = conn.execute(
            text(
                "UPDATE incidents AS i SET cluster_id = p.cluster_id "
                "FROM escalation_policies AS p "
                "WHERE i.policy_id = p.id AND i.cluster_id IS NULL "
                "  AND p.cluster_id IS NOT NULL"
            )
        ).rowcount

        print(f"  policies backfilled   {policies_updated}")
        print(f"  incidents backfilled  {incidents_updated}")

        # --- verification -----------------------------------------------------
        policy_nulls = conn.execute(
            text("SELECT count(*) FROM escalation_policies WHERE cluster_id IS NULL")
        ).scalar_one()
        # Incidents with no policy at all cannot be attributed to a cluster and
        # are reported separately — they are a pre-existing data issue, not a
        # backfill gap, and must not silently block the run.
        orphan_incidents = conn.execute(
            text("SELECT count(*) FROM incidents WHERE policy_id IS NULL")
        ).scalar_one()
        incident_nulls = conn.execute(
            text(
                "SELECT count(*) FROM incidents "
                "WHERE cluster_id IS NULL AND policy_id IS NOT NULL"
            )
        ).scalar_one()

        print()
        print(f"  policies still NULL   {policy_nulls}")
        print(f"  incidents still NULL  {incident_nulls}")
        if orphan_incidents:
            print(f"  WARNING: {orphan_incidents} incident(s) have no policy_id and "
                  f"cannot be attributed to a cluster.")

        if policy_nulls or incident_nulls:
            print("\nBackfill incomplete — rolling back.", file=sys.stderr)
            raise SystemExit(1)

        if args.dry_run:
            print("\nDry run: rolling back.")
            conn.rollback()
            return 0

    print("\nBackfill complete and verified.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
