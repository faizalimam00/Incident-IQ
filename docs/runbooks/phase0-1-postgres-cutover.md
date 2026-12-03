# Runbook — Phase 0/1: PostgreSQL cutover, clusters, and backfill

**Applies to:** IncidentIQ backend
**Risk:** Medium. Touches the database the live Grafana → Twilio alerting path
reads from. No API contract changes.
**Expected duration:** 15–20 minutes, of which ~2 minutes is a write freeze.
**Rollback:** One environment variable. See [Rollback](#rollback).

---

## 0. What this changes, and what it deliberately does not

**Changes**

- The incident domain (`escalation_policies`, `incidents`, `call_logs`,
  `contacts`, and the old `users` table) moves from SQLite `pagerduty.db` to
  the PostgreSQL database that already hosts `organizations` / `users`.
- Those tables come under Alembic control. `Base.metadata.create_all()` has been
  removed from `app/main.py`.
- The SQLite `users` table is recreated in PostgreSQL as **`legacy_users`**,
  because the platform stack already owns the name `users`. `app/models.py::User`
  maps to it, so `api_auth.py` is unchanged.
- New tables: `clusters`, `user_clusters`, `access_requests`, `otp_codes`,
  `audit_logs`.
- New **nullable** columns: `escalation_policies.cluster_id`, `incidents.cluster_id`.
- `GET /healthz` added.

**Deliberately unchanged**

- `POST /api/incidents`, `POST /twilio/voice`, `POST /twilio/status` — same
  URLs, same request shapes, same response bodies. Verified by
  `tests/test_incident_flow_regression.py`.
- Token storage: still SHA-256 hash plus `token_last4`. **Tokens are copied
  verbatim, not re-issued** — every Grafana contact point keeps working with the
  token it already has.
- No RBAC is enforced yet. No auth endpoints exist yet.

---

## 1. Pre-flight

```bash
cd Backend
source ../.venv/bin/activate
```

Confirm the PostgreSQL target is reachable and note the current SQLite counts —
these are the numbers you will verify against in step 5.

```bash
python - <<'PY'
import sqlite3
c = sqlite3.connect("pagerduty.db")
tables = ["users", "contacts", "escalation_policies", "incidents", "call_logs"]
print({t: c.execute(f'select count(*) from "{t}"').fetchone()[0] for t in tables})
PY
```

Record the output. Example from the dev environment:

```
{'users': 3, 'contacts': 4, 'escalation_policies': 1, 'incidents': 24, 'call_logs': 103}
```

### Back up both sides

```bash
cp pagerduty.db "pagerduty.db.bak.$(date +%Y%m%d-%H%M%S)"
pg_dump "$DATABASE_URL" > "pg-pre-cutover-$(date +%Y%m%d-%H%M%S).sql"
```

The SQLite copy is the one that matters — it is the rollback target.

---

## 2. Freeze writes

Stop the API so no incident is created against SQLite after the copy is taken.
This is the only window where an inbound Grafana alert would be lost.

```bash
sudo systemctl stop incidentiq-api    # or however the service is managed
```

> **Pick a quiet window.** Grafana retries a failed contact-point delivery, but
> retries are finite. Two minutes at 03:00 is cheap; two minutes during an
> active incident is not.

---

## 3. Apply migrations

```bash
alembic upgrade head
```

Expected output — three migrations, in order:

```
c6f283c579b9 -> a1b2c3d4e5f6, phase0: baseline the incident domain in PostgreSQL
a1b2c3d4e5f6 -> b2c3d4e5f6a7, phase0: clusters, cluster membership, and the user-lifecycle tables
b2c3d4e5f6a7 -> c3d4e5f6a7b8, phase0: add nullable cluster_id to escalation_policies and incidents
```

Confirm the schema matches the models exactly:

```bash
alembic check     # must print: No new upgrade operations detected.
```

---

## 4. Copy the data

Dry run first. It performs the whole copy inside a transaction, verifies the
counts, then rolls back.

```bash
python -m scripts.migrate_sqlite_to_postgres --dry-run
```

If every line reads `OK`, run it for real:

```bash
python -m scripts.migrate_sqlite_to_postgres
```

The script refuses to run against non-empty destination tables, so an
accidental second run cannot double-insert.

---

## 5. Backfill clusters

```bash
python -m scripts.backfill_clusters --dry-run
python -m scripts.backfill_clusters
```

This creates a `default` organization and a `default` cluster, points every
policy at it, and backfills incidents *from their policy* — the same rule
`escalation.trigger_incident` uses for new rows.

To create the real clusters instead of one default:

```bash
python -m scripts.backfill_clusters --cluster sng  --display-name "SNG"
python -m scripts.backfill_clusters --cluster tira --display-name "Tira"
# then re-point individual policies:
#   UPDATE escalation_policies SET cluster_id = (SELECT id FROM clusters WHERE name='tira')
#   WHERE name = '...';
# and re-run the backfill so incidents follow their policy:
python -m scripts.backfill_clusters
```

### Verify counts match pre-flight

```bash
psql "$DATABASE_URL" -c "
  SELECT 'legacy_users' t, count(*) FROM legacy_users
  UNION ALL SELECT 'contacts',            count(*) FROM contacts
  UNION ALL SELECT 'escalation_policies', count(*) FROM escalation_policies
  UNION ALL SELECT 'incidents',           count(*) FROM incidents
  UNION ALL SELECT 'call_logs',           count(*) FROM call_logs
  UNION ALL SELECT 'policies NULL cluster', count(*) FROM escalation_policies WHERE cluster_id IS NULL
  UNION ALL SELECT 'incidents NULL cluster', count(*) FROM incidents WHERE cluster_id IS NULL;
"
```

Both `NULL cluster` rows must be `0`. Everything else must match step 1.

---

## 6. Restart and verify end-to-end

```bash
sudo systemctl start incidentiq-api
curl -fsS localhost:8000/healthz     # {"status":"ok","database":"ok"}
```

Fire a real alert through the actual webhook, with a real policy token:

```bash
curl -i -X POST "$BASE_URL/api/incidents" \
  -H "Authorization: Bearer $POLICY_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Cutover smoke test","description":"Ignore",
       "severity":"low","source":"runbook"}'
```

Expect `201` and `{"id":"INC-XXXXXX","status":"triggered"}`.

Then confirm, in order:

1. The incident appears in the console.
2. It has a non-null `cluster_id`.
3. **The L1 phone actually rings**, and pressing `8` acknowledges it.

> Step 3 is the one that matters. The whole product is "a human picks up the
> phone" — a green health check that has not placed a real call proves nothing.

Finally, run the regression suite against a scratch database:

```bash
python -m pytest tests/ -q     # 11 passed
```

---

## Rollback

Nothing in this procedure writes to `pagerduty.db`, so it remains a valid,
current-as-of-the-freeze rollback target.

1. Stop the API.
2. Revert `app/database.py` to `SQLALCHEMY_DATABASE_URL = "sqlite:///./pagerduty.db"`
   and restore the `create_all` line in `app/main.py`
   (`git revert` of the cutover commit does both).
3. Restart.

Incidents created in PostgreSQL after the cutover will not be present in
SQLite. If any real incidents landed post-cutover, export them before reverting:

```bash
psql "$DATABASE_URL" -c "\copy (SELECT * FROM incidents WHERE created_at > 'CUTOVER_TIME') TO 'post-cutover-incidents.csv' CSV HEADER"
```

To roll the schema back without abandoning PostgreSQL:

```bash
alembic downgrade c6f283c579b9
```

All three migrations have tested `downgrade()` implementations; the full
up → down → up cycle is verified.

---

## Known gaps carried into later phases

| Gap | Phase |
|---|---|
| `cluster_id` is nullable; a policy created outside the backfill can still be unattributed | 4 tightens to `NOT NULL` |
| `legacy_users` and platform `users` both exist; console login still uses `legacy_users` | 2 migrates and retires it |
| No RBAC enforcement — `app/platform/core/permissions.py` is config only, read by nothing | 3 |
| No rate limiting on `/api/incidents` | 2 |
| Incidents with `policy_id IS NULL` cannot be attributed to a cluster; the backfill reports them as a warning | manual data fix |
