import enum
import json
import uuid
from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Enum, func, Text, Boolean, Uuid
from sqlalchemy.orm import relationship
from .database import Base

def generate_uuid():
    return str(uuid.uuid4())

class UserRole(str, enum.Enum):
    SUPERADMIN = "superadmin"
    USER = "user"

class ContactRole(str, enum.Enum):
    ADMIN = "Admin"
    RESPONDER = "Responder"
    OBSERVER = "Observer"

class ContactStatus(str, enum.Enum):
    ACTIVE = "Active"
    INACTIVE = "Inactive"

class IncidentStatus(str, enum.Enum):
    NEW = "NEW"
    CALLING = "CALLING"
    ACKNOWLEDGED = "ACKNOWLEDGED"
    FAILED = "FAILED"
    RESOLVED = "RESOLVED"

class User(Base):
    """
    The original console login table.

    Renamed to `legacy_users` because the platform stack owns `users` now, and
    both live in one PostgreSQL database. Nothing outside this table's own
    mapping refers to it by name — `api_auth.py` queries `models.User` — so the
    rename is invisible to every HTTP caller.

    Phase 2 migrates these accounts into `platform.models.User` (which carries
    the role/status lifecycle) and retires this table.
    """

    __tablename__ = "legacy_users"

    id = Column(String, primary_key=True, default=generate_uuid)
    email = Column(String, unique=True, index=True, nullable=False)
    password_hash = Column(String, nullable=False)
    name = Column(String, nullable=False)
    role = Column(Enum(UserRole), default=UserRole.USER)
    
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())

class Contact(Base):
    __tablename__ = "contacts"
    
    id = Column(String, primary_key=True, default=generate_uuid)
    full_name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    phone = Column(String, nullable=False)
    designation = Column(String, nullable=True)
    role = Column(Enum(ContactRole), default=ContactRole.RESPONDER)
    status = Column(Enum(ContactStatus), default=ContactStatus.ACTIVE)
    
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())

class EscalationPolicy(Base):
    __tablename__ = "escalation_policies"

    id = Column(String, primary_key=True, default=generate_uuid)
    name = Column(String, index=True)
    description = Column(String, nullable=True)

    # Owning cluster. Nullable through the migration window (Phase 0-3) and
    # tightened to NOT NULL in Phase 4 once the backfill is confirmed complete.
    cluster_id = Column(Uuid, ForeignKey("clusters.id"), nullable=True, index=True)

    # Level 1
    l1_phone = Column(String, nullable=True)
    l1_name = Column(String, nullable=True) # New
    
    # Level 2
    l2_phone = Column(String, nullable=True)
    l2_name = Column(String, nullable=True) # New
    
    # Level 3
    l3_phone = Column(String, nullable=True)
    l3_name = Column(String, nullable=True) # New
    
    twilio_from_number = Column(String, nullable=True)
    
    ring_timeout_sec = Column(Integer, default=20)
    dtmf_timeout_sec = Column(Integer, default=8)
    escalation_delay_sec = Column(Integer, default=60) # Delay between levels
    
    # Token
    api_token_hash = Column(String, nullable=True, index=True)
    token_last4 = Column(String, nullable=True)
    
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())

    incidents = relationship("Incident", back_populates="policy")

class Incident(Base):
    __tablename__ = "incidents"

    id = Column(String, primary_key=True, default=generate_uuid)
    policy_id = Column(String, ForeignKey("escalation_policies.id"))

    # Denormalised from the resolved policy at creation time (see
    # `services.escalation.trigger_incident`). Copied rather than joined so that
    # cluster-scoped incident queries stay single-table, and so an incident's
    # cluster attribution survives the policy later being moved or deleted.
    cluster_id = Column(Uuid, ForeignKey("clusters.id"), nullable=True, index=True)

    title = Column(String, default="Untitled Incident")
    description = Column(String)
    severity = Column(String, default="critical") # critical, high, low
    
    status = Column(Enum(IncidentStatus), default=IncidentStatus.NEW)
    current_level = Column(Integer, default=0)
    
    acknowledged_by = Column(String, nullable=True) 
    ack_level = Column(Integer, nullable=True)
    ack_method = Column(String, nullable=True) 
    
    # Store full payload
    payload_json = Column(Text, default="{}")
    
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())

    # Silence Feature
    is_silenced = Column(Boolean, default=False)
    silenced_at = Column(DateTime, nullable=True)
    silenced_until = Column(DateTime, nullable=True)
    silenced_by = Column(String, nullable=True)
    silence_reason = Column(String, nullable=True)
    unsilenced_at = Column(DateTime, nullable=True)
    unsilenced_by = Column(String, nullable=True)

    policy = relationship("EscalationPolicy", back_populates="incidents")
    call_logs = relationship("CallLog", back_populates="incident")
    
    @property
    def payload(self):
        try:
            return json.loads(self.payload_json)
        except:
             return {}

class CallLog(Base):
    __tablename__ = "call_logs"

    id = Column(String, primary_key=True, default=generate_uuid)
    incident_id = Column(String, ForeignKey("incidents.id"))
    
    level = Column(Integer)
    to_number = Column(String)
    call_sid = Column(String, nullable=True)
    status = Column(String)
    digits = Column(String, nullable=True)
    
    created_at = Column(DateTime, default=func.now())

    incident = relationship("Incident", back_populates="call_logs")
