from sqlalchemy.orm import Session
from datetime import datetime
from app import models
from app.services import twilio_client
from app.services import alert_routing
from app.config import BASE_URL, DEFAULT_TWILIO_FROM
import json

def trigger_incident(db: Session, policy_id: str = None, title: str = "", description: str = "", source: str = "manual", severity: str = "critical", payload: dict = None, id: str = None, trigger: bool = True, chain=None, cluster_id=None):
    import random
    import string
    
    if not id:
        # Generate readable ID: INC-XXXXXX
        suffix = ''.join(random.choices(string.ascii_uppercase + string.digits, k=6))
        id = f"INC-{suffix}"

    # Attribute the incident to a cluster. Three sources, in priority order:
    #   1. an explicit cluster_id from the caller,
    #   2. the resolved chain (a cluster token, or a policy carrying a cluster),
    #   3. a lookup of the policy, for the manual-creation path.
    #
    # Done in application code rather than a trigger to match the rest of this
    # codebase, and because this is the only place incidents are created.
    #
    # `cluster_id` stays nullable until phase 4, so a policy the backfill has
    # not reached still produces a working incident — an unattributed incident
    # is far better than a dropped page.
    if chain is not None:
        cluster_id = cluster_id or chain.cluster_id
        policy_id = policy_id or chain.policy_id
    if cluster_id is None and policy_id is not None:
        policy_row = db.query(models.EscalationPolicy).filter(
            models.EscalationPolicy.id == policy_id
        ).first()
        cluster_id = policy_row.cluster_id if policy_row else None

    # Create Incident
    incident = models.Incident(
        id=id, # Explicitly set ID
        policy_id=policy_id,
        cluster_id=cluster_id,
        title=title,
        description=description,
        status=models.IncidentStatus.NEW,
        current_level=0,
        severity=severity,
        payload_json=json.dumps(payload) if payload else "{}"
    )
    if id:
        incident.id = id

    # Check for Silence Inheritance (Same Title, Active, Silenced)
    existing_silenced = db.query(models.Incident).filter(
        models.Incident.title == title,
        models.Incident.is_silenced == True,
        models.Incident.status != models.IncidentStatus.RESOLVED
    ).order_by(models.Incident.created_at.desc()).first()

    if existing_silenced:
        should_inherit = False
        if existing_silenced.silenced_until:
             if datetime.utcnow() < existing_silenced.silenced_until:
                 should_inherit = True
        else:
             should_inherit = True
        
        if should_inherit:
            print(f"Inheriting silence for new incident '{title}' from existing incident {existing_silenced.id}.")
            incident.is_silenced = True
            incident.silenced_at = datetime.utcnow()
            incident.silenced_until = existing_silenced.silenced_until
            incident.silence_reason = existing_silenced.silence_reason
            incident.silenced_by = "System (Inherited)"
        
    db.add(incident)
    db.commit()
    db.refresh(incident)
    
    # Start Escalation
    if trigger:
        escalate_incident(db, incident.id)
    return incident

def escalate_incident(db: Session, incident_id: str):
    incident = db.query(models.Incident).filter(models.Incident.id == incident_id).first()
    if not incident or incident.status in [models.IncidentStatus.ACKNOWLEDGED, models.IncidentStatus.RESOLVED]:
        return

    next_level = incident.current_level + 1

    # The chain may come from the incident's cluster or, during the deprecation
    # window, its legacy policy. `alert_routing` owns that decision.
    chain = alert_routing.chain_for_incident(db, incident)
    if chain is None:
        incident.status = models.IncidentStatus.FAILED
        db.commit()
        print(f"Incident {incident.id}: FAILED (no escalation chain resolvable)")
        return

    target_phone = chain.phone_for_level(next_level)

    if not target_phone:
        # End of chain
        incident.status = models.IncidentStatus.FAILED
        db.commit()
        print(f"Incident {incident.id}: FAILED (No phone for Level {next_level})")
        return

    # Silence Logic
    if incident.is_silenced:
        now = datetime.utcnow()
        if incident.silenced_until and now >= incident.silenced_until:
             # Auto-unsilence
             incident.is_silenced = False
             incident.silenced_until = None
             incident.unsilenced_at = now
             incident.unsilenced_by = "System (Expired)"
             db.commit()
             print(f"Incident {incident.id}: Silence expired. Unsilencing and proceeding.")
        else:
             # Suppress Call
             print(f"Incident {incident.id}: Call suppressed (Silenced).")
             # We should probably still update the state to "CALLING" effectively "Skipping" this level? 
             # Or just do nothing and let it sit? 
             # Requirement: "No triggers". 
             # If we do nothing, it stays in NEW or whatever state. 
             # If it was NEW, it stays NEW.
             return

    # Update State
    incident.status = models.IncidentStatus.CALLING
    incident.current_level = next_level
    db.commit()

    # Make Call
    webhook_url = f"{BASE_URL}/twilio/voice?incident_id={incident.id}&level={next_level}"
    status_callback = f"{BASE_URL}/twilio/status?incident_id={incident.id}&level={next_level}"
    
    print(f"Calling Level {next_level}: {target_phone} for Incident {incident.title}")
    print(f"DEBUG: Webhook URL: {webhook_url}")
    
    from_number = chain.twilio_from_number or DEFAULT_TWILIO_FROM

    call_sid = twilio_client.make_call(
        to_number=target_phone,
        from_number=from_number,
        webhook_url=webhook_url,
        status_callback_url=status_callback,
        timeout=chain.ringing_timeout_sec
    )
    
    # Log
    log = models.CallLog(
        incident_id=incident.id,
        call_sid=call_sid,
        to_number=target_phone,
        level=next_level,
        status="initiated"
    )
    db.add(log)
    db.commit()
