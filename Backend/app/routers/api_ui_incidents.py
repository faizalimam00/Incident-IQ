from fastapi import APIRouter, Depends, Form, HTTPException
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func
from app.database import get_db
from app import models, services
from app.services import escalation
from pydantic import BaseModel
from typing import Optional, List, Dict
from collections import defaultdict

from fastapi import APIRouter, Depends, Form, HTTPException, Request

# ... imports ...

router = APIRouter(prefix="/api/ui/incidents", tags=["api_ui_incidents"])

@router.delete("/{id}")
def delete_incident(id: str, delete_group: bool = False, request: Request = None, db: Session = Depends(get_db)):
    # Security check
    # Allow request to be None for internal calls if needed, but here it's an API
    if request:
        auth_header = request.headers.get("Authorization")
        # Check for direct value or Bearer
        expected_token = "FaizaldeletesIncident"
        if not auth_header or (auth_header != expected_token and auth_header != f"Bearer {expected_token}"):
            raise HTTPException(status_code=403, detail="Unauthorized: Invalid delete token")

    incident = db.query(models.Incident).filter(models.Incident.id == id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    
    deleted_count = 0
    
    if delete_group:
        # Delete all incidents with same title (that are not already hard deleted obviously)
        # We might want to restrict to non-resolved? Or just all? 
        # Plan said "all incidents with same title". Let's do all to be safe and clean.
        group_incidents = db.query(models.Incident).filter(models.Incident.title == incident.title).all()
        
        for inc in group_incidents:
            # Delete associated call logs first
            db.query(models.CallLog).filter(models.CallLog.incident_id == inc.id).delete()
            db.delete(inc)
            deleted_count += 1
    else:
        # Delete associated call logs first (if not cascading)
        db.query(models.CallLog).filter(models.CallLog.incident_id == id).delete()
        db.delete(incident)
        deleted_count = 1
        
    db.commit()
    
    return {"status": "DELETED", "id": id, "count": deleted_count, "group_deleted": delete_group}

class TriggerPayload(BaseModel):
    title: str
    description: str
    policy_id: str
    incident_id: Optional[str] = None
    trigger: bool = True

@router.get("/{id}")
def get_incident_detail(id: str, db: Session = Depends(get_db)):
    incident = db.query(models.Incident).options(
        joinedload(models.Incident.policy),
        joinedload(models.Incident.call_logs)
    ).filter(models.Incident.id == id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    return incident

@router.get("/")
def list_incidents_ui(
    status: str = None, 
    policy_id: str = None, 
    q: str = None, 
    grouped: bool = True,
    db: Session = Depends(get_db)
):
    query = db.query(models.Incident).options(joinedload(models.Incident.policy)).order_by(models.Incident.created_at.desc())
    
    if status and status != "ALL": 
        if status == "TRIGGERED":
             # TRIGGERED in UI encompasses NEW, CALLING, and FAILED in Backend
             # AND explicitly active (not silenced)
             query = query.filter(
                 models.Incident.status.in_([models.IncidentStatus.NEW, models.IncidentStatus.CALLING, models.IncidentStatus.FAILED]),
                 models.Incident.is_silenced == False
             )
        elif status == "SILENCED":
            # Show ONLY silenced incidents that are NOT resolved
            query = query.filter(
                models.Incident.is_silenced == True,
                models.Incident.status != models.IncidentStatus.RESOLVED
            )
        else:
             query = query.filter(models.Incident.status == status)

    if policy_id and policy_id != "ALL": 
        query = query.filter(models.Incident.policy_id == policy_id)
    if q: 
        query = query.filter(models.Incident.title.contains(q) | models.Incident.description.contains(q))

    incidents = query.all()
    
    # Group incidents by title if requested
    if grouped:
        grouped_data = defaultdict(list)
        for incident in incidents:
            grouped_data[incident.title].append({
                "id": incident.id,
                "policy_id": incident.policy_id,
                "title": incident.title,
                "description": incident.description,
                "severity": incident.severity,
                "status": incident.status,
                "current_level": incident.current_level,
                "acknowledged_by": incident.acknowledged_by,
                "ack_level": incident.ack_level,
                "ack_method": incident.ack_method,
                "created_at": incident.created_at,
                "updated_at": incident.updated_at,
                "policy": {
                    "id": incident.policy.id,
                    "name": incident.policy.name,
                    "l1_name": incident.policy.l1_name,
                    "l1_phone": incident.policy.l1_phone,
                } if incident.policy else None,
                "is_silenced": incident.is_silenced,
                "silenced_until": incident.silenced_until,
                "silence_reason": incident.silence_reason
            })
        
        # Convert to list of grouped incidents
        result = []
        for title, incidents_list in grouped_data.items():
            # Sort incidents by created_at desc
            incidents_list.sort(key=lambda x: x["created_at"], reverse=True)
            most_recent = incidents_list[0]
            
            # Split incidents into sessions based on RESOLVED status
            # Algorithm: Iterate Newest to Oldest. A RESOLVED status marks the end of an older session (start of a new group in our iteration),
            # UNLESS it is the very first item (meaning the latest session itself is Resolved).
            
            sessions = []
            current_session = []
            
            for inc in incidents_list:
                status_val = inc["status"].value if hasattr(inc["status"], "value") else str(inc["status"])
                
                if status_val == "RESOLVED":
                    # If we already have items in current_session, this RESOLVED item belongs to the *previous* (older) session
                    if current_session:
                        sessions.append(current_session)
                        current_session = []
                    current_session.append(inc)
                else:
                    current_session.append(inc)
            
            if current_session:
                sessions.append(current_session)
            
            # The "Latest Session" is the first one
            latest_session = sessions[0] if sessions else []
            
            # Count statuses (Only for Latest Session)
            status_counts = defaultdict(int)
            active_silenced_count = 0
            active_count = 0
            
            for inc in latest_session:
                status_val = inc["status"].value if hasattr(inc["status"], "value") else str(inc["status"])
                status_counts[status_val] += 1
                
                # Check for active (TRIGGERED equivalent) statuses
                if status_val in ["NEW", "CALLING", "FAILED", "TRIGGERED"]:
                    active_count += 1
                    if inc.get("is_silenced"):
                        active_silenced_count += 1
            
            # Determine overall status (Only for Latest Session)
            if active_count > 0:
                if active_silenced_count == active_count:
                    overall_status = "SILENCED"
                else:
                    overall_status = "TRIGGERED"
            elif status_counts.get("ACKNOWLEDGED", 0) > 0:
                overall_status = "ACKNOWLEDGED"
            elif status_counts.get("RESOLVED", 0) == len(latest_session) and len(latest_session) > 0:
                overall_status = "RESOLVED"
            else:
                overall_status = "TRIGGERED" # Default or empty
            
            result.append({
                "title": title,
                "count": len(latest_session), # Count only latest session
                "overall_status": overall_status,
                "status_counts": status_counts,
                "incidents": incidents_list, # Return ALL incidents so frontend can show history
                "most_recent": most_recent,
                "policy": most_recent["policy"]
            })
        
        # Sort by most recent incident
        result.sort(key=lambda x: x["most_recent"]["created_at"], reverse=True)
        return result
    else:
        return incidents

@router.post("/trigger")
def trigger_incident_ui(payload: TriggerPayload, db: Session = Depends(get_db)):
    final_title = payload.title if payload.title else (payload.description[:30] + "..." if len(payload.description) > 30 else payload.description)
    
    incident = escalation.trigger_incident(
        db, 
        payload.policy_id, 
        final_title, 
        payload.description, 
        "web_ui", 
        payload={"description": payload.description},
        id=payload.incident_id,
        trigger=payload.trigger
    )
    
    status = "triggered" if payload.trigger else "created"
    return {"id": incident.id, "status": status}

from pydantic import BaseModel
from typing import Optional

class AckPayload(BaseModel):
    acknowledged_by: Optional[str] = None

class AssignPayload(BaseModel):
    responder_name: str

@router.post("/{id}/ack")
def ack_incident_ui(id: str, payload: AckPayload = None, db: Session = Depends(get_db)):
    incident = db.query(models.Incident).options(joinedload(models.Incident.policy)).filter(models.Incident.id == id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    
    # Determine who is acknowledging
    # If provided in payload, use that. Otherwise fallback to policy logic or generic "Web User"
    if payload and payload.acknowledged_by:
        acknowledged_by = payload.acknowledged_by
    else:
        # Fallback logic
        policy = incident.policy
        level = incident.current_level
        acknowledged_by = "Web User"
        
        if policy:
            if level == 1:
                acknowledged_by = policy.l1_name or policy.l1_phone or "Level 1"
            elif level == 2:
                acknowledged_by = policy.l2_name or policy.l2_phone or "Level 2"
            elif level == 3:
                acknowledged_by = policy.l3_name or policy.l3_phone or "Level 3"
    
    incident.status = models.IncidentStatus.ACKNOWLEDGED
    incident.acknowledged_by = acknowledged_by
    incident.ack_level = incident.current_level
    incident.ack_method = "web_ui"
    incident.updated_at = datetime.utcnow()
    
    db.commit()
    return {"status": "ACKNOWLEDGED", "by": acknowledged_by}

@router.post("/{id}/assign")
def assign_responder(id: str, payload: AssignPayload, db: Session = Depends(get_db)):
    incident = db.query(models.Incident).filter(models.Incident.id == id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
        
    incident.acknowledged_by = payload.responder_name
    # If incident was NEW/TRIGGERED, acknowledging it by assigning implies acknowledgement.
    if incident.status in [models.IncidentStatus.NEW, models.IncidentStatus.CALLING, models.IncidentStatus.FAILED]:
        incident.status = models.IncidentStatus.ACKNOWLEDGED
        incident.ack_method = "manual_assignment"
        incident.ack_level = incident.current_level
        
    incident.updated_at = datetime.utcnow()
    db.commit()
    
    return {"status": "assigned", "assigned_to": payload.responder_name}

@router.post("/{id}/resolve")
def resolve_incident_ui(id: str, db: Session = Depends(get_db)):
    incident = db.query(models.Incident).filter(models.Incident.id == id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
        
    incident.status = models.IncidentStatus.RESOLVED
    db.commit()
    return {"status": "RESOLVED"}

from datetime import datetime, timedelta

class SilencePayload(BaseModel):
    reason: Optional[str] = None
    duration_minutes: Optional[int] = None

@router.post("/{id}/silence")
def silence_incident(id: str, payload: SilencePayload, db: Session = Depends(get_db)):
    incident = db.query(models.Incident).filter(models.Incident.id == id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")

    # Determine Silence Settings
    silenced_until = None
    if payload.duration_minutes:
        silenced_until = datetime.utcnow() + timedelta(minutes=payload.duration_minutes)
    
    # Bulk Silence: Find all open incidents with the same title
    related_incidents = db.query(models.Incident).filter(
        models.Incident.title == incident.title,
        models.Incident.status != models.IncidentStatus.RESOLVED
    ).all()
    
    count = 0
    for inc in related_incidents:
        inc.is_silenced = True
        inc.silenced_at = datetime.utcnow()
        inc.silence_reason = payload.reason
        inc.silenced_by = "Web User"
        inc.silenced_until = silenced_until
        count += 1
        
    db.commit()
    return {"status": "SILENCED", "silenced_until": silenced_until, "count": count}

# ... (unsilence remains same, maybe bulk unsilence too?)

@router.post("/{id}/unsilence")
def unsilence_incident(id: str, db: Session = Depends(get_db)):
    incident = db.query(models.Incident).filter(models.Incident.id == id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")

    incident.is_silenced = False
    incident.silenced_until = None
    incident.unsilenced_at = datetime.utcnow()
    incident.unsilenced_by = "Web User"
    
    db.commit()
    
    # Resume escalation if applicable
    if incident.status not in [models.IncidentStatus.ACKNOWLEDGED, models.IncidentStatus.RESOLVED]:
        print(f"Resuming escalation for Incident {incident.id} after unsilencing.")
        escalation.escalate_incident(db, incident.id)

    return {"status": "UNSILENCED"}

class ResolveGroupPayload(BaseModel):
    title: str

@router.post("/resolve-group")
def resolve_incident_group(payload: ResolveGroupPayload, db: Session = Depends(get_db)):
    print(f"DEBUG: Attempting to resolve group with title: '{payload.title}'")
    # Find all incidents with this title that are NOT resolved
    incidents = db.query(models.Incident).filter(
        models.Incident.title == payload.title,
        models.Incident.status != models.IncidentStatus.RESOLVED
    ).all()
    
    print(f"DEBUG: Found {len(incidents)} open incidents for title '{payload.title}'")
    
    count = 0
    for inc in incidents:
        inc.status = models.IncidentStatus.RESOLVED
        count += 1
        
    db.commit()
    print(f"DEBUG: Resolved {count} incidents. Committed.")
    return {"status": "RESOLVED", "count": count}
