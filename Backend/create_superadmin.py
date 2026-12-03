"""
Quick script to create a test superadmin user for development/testing.
Run this to add a superadmin user to the database.
"""
import sys
# Ensure we can find the app module
sys.path.append('/Users/faizal/Desktop/Hackathon/Backend')

from app.database import SessionLocal
from app.models import User, UserRole
from app.services.auth import hash_password

def create_superadmin():
    db = SessionLocal()
    try:
        # Check if superadmin exists
        existing = db.query(User).filter(User.email == "admin@incidentio.com").first()
        if existing:
            print("Superadmin already exists!")
            return
        
        # Create superadmin
        superadmin = User(
            email="admin@incidentio.com",
            name="Super Admin",
            password_hash=hash_password("admin123"),
            role=UserRole.SUPERADMIN
        )
        
        db.add(superadmin)
        db.commit()
        print("✅ Superadmin created successfully!")
        print("Email: admin@incidentio.com")
        print("Password: admin123")
        
    except Exception as e:
        print(f"❌ Error: {e}")
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    create_superadmin()
