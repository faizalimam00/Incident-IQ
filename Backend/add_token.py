#!/usr/bin/env python3
"""
Quick script to add API token to existing policy
"""
import sys
sys.path.append('/Users/faizal/Desktop/Hackathon/Backend')

from app.database import SessionLocal
from app.models import EscalationPolicy
from app.services.auth import hash_token

def add_token_to_policy(policy_id, raw_token):
    db = SessionLocal()
    
    policy = db.query(EscalationPolicy).filter(EscalationPolicy.id == policy_id).first()
    if not policy:
        print(f"❌ Policy {policy_id} not found")
        db.close()
        return
    
    # Hash and store token
    policy.api_token_hash = hash_token(raw_token)
    policy.token_last4 = raw_token[-4:]
    
    db.commit()
    print(f"✅ Token added to policy '{policy.name}'")
    print(f"   Last 4 chars: {policy.token_last4}")
    print(f"\nYou can now use this token:")
    print(f"   {raw_token}")
    
    db.close()

if __name__ == "__main__":
    # Your existing policy
    policy_id = "2856fe73-5eac-49d7-ba29-939fb79d4797"
    
    # The token you generated
    token = "36d2da241c42f4893dd9375ab4410eef3f16ead2504c2dc4a90dc78ea63dd323"
    
    add_token_to_policy(policy_id, token)
