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
import os

DB_PATH = 'pagerduty.db'

def migrate_silence():
    if not os.path.exists(DB_PATH):
        print(f"Database not found at {DB_PATH}")
        return

    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        
        # Check if column exists
        cursor.execute("PRAGMA table_info(incidents)")
        columns = [info[1] for info in cursor.fetchall()]
        
        new_columns = {
            'is_silenced': 'BOOLEAN DEFAULT 0',
            'silenced_at': 'DATETIME',
            'silenced_until': 'DATETIME',
            'silenced_by': 'VARCHAR',
            'silence_reason': 'VARCHAR',
            'unsilenced_at': 'DATETIME',
            'unsilenced_by': 'VARCHAR'
        }

        for col, dtype in new_columns.items():
            if col not in columns:
                print(f"Adding '{col}' column...")
                try:
                    cursor.execute(f"ALTER TABLE incidents ADD COLUMN {col} {dtype}")
                except Exception as e:
                    print(f"Error adding {col}: {e}")
            else:
                print(f"Column '{col}' already exists.")
        
        conn.commit()
        print("Migration successful.")
        conn.close()
    except Exception as e:
        print(f"Migration failed: {e}")

if __name__ == "__main__":
    migrate_silence()
