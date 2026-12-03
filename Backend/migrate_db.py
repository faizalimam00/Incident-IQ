"""
SUPERSEDED — do not run.

This is a one-off SQLite migration from before the PostgreSQL cutover. The
schema change it applied is now part of the Alembic baseline
(`a1b2c3d4e5f6_phase0_baseline_incident_domain`). Running it today would write
to the stale `pagerduty.db` file, which nothing reads any more, and give a
false impression that something changed.

Kept only as a record of how the SQLite schema evolved.
See docs/runbooks/phase0-1-postgres-cutover.md.
"""

import sqlite3

def migrate():
    try:
        conn = sqlite3.connect('pagerduty.db')
        cursor = conn.cursor()
        
        # Check if column exists
        cursor.execute("PRAGMA table_info(escalation_policies)")
        columns = [info[1] for info in cursor.fetchall()]
        
        if 'escalation_delay_sec' not in columns:
            print("Adding 'escalation_delay_sec' column...")
            cursor.execute("ALTER TABLE escalation_policies ADD COLUMN escalation_delay_sec INTEGER DEFAULT 60")
            conn.commit()
            print("Migration successful.")
        else:
            print("Column 'escalation_delay_sec' already exists.")
            
        conn.close()
    except Exception as e:
        print(f"Migration failed: {e}")

if __name__ == "__main__":
    migrate()
