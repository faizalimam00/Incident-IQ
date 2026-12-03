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

"""
Quick script to insert test users directly via SQL

Run: python3 scripts/insert_test_users.py
"""

import sqlite3
import sys
import os
from passlib.context import CryptContext

# Password hashing
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

def insert_users():
    # Connect to the database
    db_path = "incident_management.db"
    
    if not os.path.exists(db_path):
        print(f"❌ Database not found at {db_path}")
        return
    
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    try:
        # Hash passwords
        admin_hash = pwd_context.hash("admin")
        user_hash = pwd_context.hash("user")
        
        # Generate UUIDs
        import uuid
        admin_id = str(uuid.uuid4())
        user_id = str(uuid.uuid4())
        
        # Check if users already exist
        cursor.execute("SELECT COUNT(*) FROM users WHERE email = 'admin@incidentio.com'")
        if cursor.fetchone()[0] > 0:
            print("❌ Admin user already exists")
            return
        
        # Insert admin
        cursor.execute("""
            INSERT INTO users (id, email, password_hash, name, role, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, datetime('now'), datetime('now'))
        """, (admin_id, "admin@incidentio.com", admin_hash, "Admin User", "superadmin"))
        
        # Insert regular user
        cursor.execute("""
            INSERT INTO users (id, email, password_hash, name, role, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, datetime('now'), datetime('now'))
        """, (user_id, "user@incidentio.com", user_hash, "Regular User", "user"))
        
        conn.commit()
        
        print("✅ Users created successfully!")
        print("\nSuperadmin credentials:")
        print("  Email: admin@incidentio.com")
        print("  Password: admin")
        print("\nUser credentials:")
        print("  Email: user@incidentio.com")
        print("  Password: user")
        
    except Exception as e:
        print(f"❌ Error: {e}")
        conn.rollback()
    finally:
        conn.close()

if __name__ == "__main__":
    insert_users()
