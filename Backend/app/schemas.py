from pydantic import BaseModel, Field, validator, EmailStr
from typing import List, Optional, Dict, Any
from datetime import datetime
from .models import IncidentStatus

# Contact Schemas
class ContactBase(BaseModel):
    full_name: str = Field(..., min_length=1, max_length=100)
    email: EmailStr
    phone: str = Field(..., min_length=10, max_length=20)
    designation: Optional[str] = None
    role: str = "Responder"
    status: str = "Active"

class ContactCreate(ContactBase):
    pass

class ContactUpdate(BaseModel):
    full_name: Optional[str] = Field(None, min_length=1, max_length=100)
    email: Optional[EmailStr] = None
    phone: Optional[str] = Field(None, min_length=10, max_length=20)
    designation: Optional[str] = None
    role: Optional[str] = None
    status: Optional[str] = None

class ContactResponse(ContactBase):
    id: str
    created_at: datetime
    updated_at: datetime
    
    class Config:
        orm_mode = True

# ... Previous schemas ...
class PolicyLevelBase(BaseModel):
    level: int
    phone_number: str
    ring_timeout: int = 30

class PolicyLevelCreate(PolicyLevelBase):
    pass

class PolicyLevel(PolicyLevelBase):
    id: int
    policy_id: int
    class Config:
        orm_mode = True

class EscalationPolicyBase(BaseModel):
    name: str
    description: Optional[str] = None
    twilio_from_number: str

class EscalationPolicy(EscalationPolicyBase):
    id: int
    created_at: datetime
    levels: List[PolicyLevel] = []
    # Never return the token hash
    
    class Config:
        orm_mode = True

class IncidentPayload(BaseModel):
    title: str
    description: str
    severity: str = "critical"
    source: str = "manual"
    metadata: Dict[str, Any] = {}

class Incident(BaseModel):
    id: int
    title: str
    description: str
    status: IncidentStatus
    current_level: int
    acknowledged_by: Optional[str]
    created_at: datetime
    
    # Silence Feature
    is_silenced: bool = False
    silenced_at: Optional[datetime] = None
    silenced_until: Optional[datetime] = None
    silenced_by: Optional[str] = None
    silence_reason: Optional[str] = None
    unsilenced_at: Optional[datetime] = None
    unsilenced_by: Optional[str] = None
    
    class Config:
        orm_mode = True

class BolticPayload(BaseModel):
    incident_id: str
    message: str
    from_number: str
    levels: List[Dict[str, Any]]
    twiml_base_url: str
