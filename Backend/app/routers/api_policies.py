from fastapi import APIRouter, Depends, Form, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app import models, schemas
from app.services import auth
from datetime import datetime
from pydantic import BaseModel
from typing import Optional
from pydantic import BaseModel

router = APIRouter(prefix="/api/policies", tags=["api_policies"])

class PolicyCreate(BaseModel):
    name: str
    description: str = None
    l1_phone: str
    l1_name: str = None
    l2_phone: str = None
    l2_name: str = None
    l3_phone: str = None
    l3_name: str = None
    ring_timeout: int = 20
    dtmf_timeout: int = 8
    escalation_delay: int = 60
    api_token: Optional[str] = None  # Raw token from frontend

@router.get("/")
def list_policies_api(db: Session = Depends(get_db)):
    policies = db.query(models.EscalationPolicy).order_by(models.EscalationPolicy.created_at.desc()).all()
    return policies

@router.post("/")
def create_policy_api(policy: PolicyCreate, db: Session = Depends(get_db)):
    new_policy = models.EscalationPolicy(
        name=policy.name,
        description=policy.description,
        l1_phone=policy.l1_phone, l1_name=policy.l1_name,
        l2_phone=policy.l2_phone, l2_name=policy.l2_name,
        l3_phone=policy.l3_phone, l3_name=policy.l3_name,
        ring_timeout_sec=policy.ring_timeout,
        dtmf_timeout_sec=policy.dtmf_timeout,
        escalation_delay_sec=policy.escalation_delay
    )
    
    # Hash and store API token if provided
    if policy.api_token:
        new_policy.api_token_hash = auth.hash_token(policy.api_token)
        new_policy.token_last4 = policy.api_token[-4:]
    
    db.add(new_policy)
    db.commit()
    db.refresh(new_policy)
    return new_policy

@router.put("/{id}")
def update_policy_api(id: str, policy: PolicyCreate, db: Session = Depends(get_db)):
    existing_policy = db.query(models.EscalationPolicy).filter(models.EscalationPolicy.id == id).first()
    if not existing_policy:
        raise HTTPException(status_code=404, detail="Policy not found")
    
    # Update fields
    existing_policy.name = policy.name
    existing_policy.description = policy.description
    existing_policy.l1_phone = policy.l1_phone
    existing_policy.l1_name = policy.l1_name
    existing_policy.l2_phone = policy.l2_phone
    existing_policy.l2_name = policy.l2_name
    existing_policy.l3_phone = policy.l3_phone
    existing_policy.l3_name = policy.l3_name
    existing_policy.ring_timeout_sec = policy.ring_timeout
    existing_policy.dtmf_timeout_sec = policy.dtmf_timeout
    existing_policy.escalation_delay_sec = policy.escalation_delay
    
    # Update API token if provided
    if policy.api_token:
        existing_policy.api_token_hash = auth.hash_token(policy.api_token)
        existing_policy.token_last4 = policy.api_token[-4:]
    
    db.commit()
    db.refresh(existing_policy)
    return existing_policy

@router.delete("/{id}")
def delete_policy_api(id: str, db: Session = Depends(get_db)):
    policy = db.query(models.EscalationPolicy).filter(models.EscalationPolicy.id == id).first()
    if not policy:
        raise HTTPException(status_code=404, detail="Policy not found")
    db.delete(policy)
    db.commit()
    return {"status": "deleted"}
