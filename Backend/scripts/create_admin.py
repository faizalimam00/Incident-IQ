"""
Create initial admin user for the system

Run this script once to create the admin user:
    cd Backend
    python scripts/create_admin.py
"""

import sys
import os

# Add parent directory to path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.database import SessionLocal
from app.models import User, UserRole
from app.services.auth import hash_password

def create_admin():
    db = SessionLocal()
    
    try:
        # Check if admin already exists
        existing_admin = db.query(User).filter(User.email == "admin@incidentio.com").first()
        if existing_admin:
            print("❌ Admin user already exists!")
            return
        
        # Create superadmin
        admin = User(
            email="admin@incidentio.com",
            password_hash=hash_password("admin"),
            name="Admin User",
            role=UserRole.SUPERADMIN
        )
        db.add(admin)
        
        # Create regular user
        user = User(
            email="user@incidentio.com",
            password_hash=hash_password("user"),
            name="Regular User",
            role=UserRole.USER
        )
        db.add(user)
        
        db.commit()
        
        print("✅ Users created successfully!")
        print("\nSuperadmin credentials:")
        print("  Email: admin@incidentio.com")
        print("  Password: admin")
        print("\nUser credentials:")
        print("  Email: user@incidentio.com")
        print("  Password: user")
        
    except Exception as e:
        print(f"❌ Error creating users: {e}")
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    create_admin()
