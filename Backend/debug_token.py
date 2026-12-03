from app.database import SessionLocal
from app import models
from app.services import auth

db = SessionLocal()

print("--- Policies ---")
policies = db.query(models.EscalationPolicy).all()
for p in policies:
    print(f"ID: {p.id}")
    print(f"Name: {p.name}")
    print(f"Token Hash: {p.api_token_hash}")
    print(f"Token Last4: {p.token_last4}")
    print("-" * 20)

print("\n--- Test Token verification ---")
test_token = input("Enter token to test (or press enter to skip): ")
if test_token:
    hashed = auth.hash_token(test_token.strip())
    print(f"Raw: '{test_token.strip()}'")
    print(f"Hash: {hashed}")
    
    match = db.query(models.EscalationPolicy).filter(models.EscalationPolicy.api_token_hash == hashed).first()
    if match:
        print(f"SUCCESS! Matches policy: {match.name}")
    else:
        print("FAILURE! No match found.")
