from app import models
from app.services import twilio_client
from app.services import alert_routing
from sqlalchemy.orm import Session
from fastapi import APIRouter, Depends, Request, Form, BackgroundTasks
from fastapi.responses import Response
from app.database import get_db

router = APIRouter(prefix="/twilio", tags=["twilio"])

@router.post("/voice")
async def twilio_voice(incident_id: str, level: int, db: Session = Depends(get_db)):
    incident = db.query(models.Incident).filter(models.Incident.id == incident_id).first()
    if not incident or incident.status in [models.IncidentStatus.ACKNOWLEDGED, models.IncidentStatus.RESOLVED]:
        return Response(content=str(twilio_client.VoiceResponse().hangup()), media_type="application/xml")

    # Determine "Next Person" name
    # If currently calling Level 1, we want to say "Press 6 to escalate to <Level 2 Name>"
    # The chain comes from the incident's cluster, falling back to its legacy
    # policy — see services/alert_routing.
    chain = alert_routing.chain_for_incident(db, incident)
    if chain is None:
        return Response(content=str(twilio_client.VoiceResponse().hangup()), media_type="application/xml")

    next_name = "the next level"
    if level == 1:
        next_name = chain.l2_name or "Level 2"
    elif level == 2:
        next_name = chain.l3_name or "Level 3"
        
    action_url = f"/twilio/dtmf?incident_id={incident_id}&level={level}&retry=0"
    
    # Generate Custom TwiML
    response = twilio_client.VoiceResponse()
    response.say(f"Alert: {incident.title}. {incident.description}")
    
    gather = response.gather(num_digits=1, action=action_url, timeout=chain.keypad_timeout_sec)
    gather.say(f"Press 8 to acknowledge. Press 6 to escalate to {next_name}.")
    
    # Redirect to DTMF handler on timeout (no input)
    response.redirect(action_url)

    return Response(content=str(response), media_type="application/xml")

# ... (Keep DTMF and Status endpoints same as before, they just logic) ...
# I need to preserve the others to not break them.
@router.post("/dtmf")
async def twilio_dtmf(incident_id: str, level: int, retry: int = 0, Digits: str = Form(None), db: Session = Depends(get_db)):
    from app.services import escalation
    incident = db.query(models.Incident).filter(models.Incident.id == incident_id).first()
    if not incident: return Response(content=str(twilio_client.VoiceResponse().hangup()), media_type="application/xml")
    
    resp = twilio_client.VoiceResponse()
    if Digits == '8':
        # Determine who acknowledged based on level
        chain = alert_routing.chain_for_incident(db, incident)
        acknowledged_by = chain.responder_label(level) if chain else "Unknown"
        
        incident.status = models.IncidentStatus.ACKNOWLEDGED
        incident.ack_level = level
        incident.ack_method = "dtmf"
        incident.acknowledged_by = acknowledged_by
        db.commit()
        resp.say("Acknowledged. Goodbye.")
        resp.hangup()
    elif Digits == '6':
        resp.say("Escalating.")
        resp.hangup()
        escalation.escalate_incident(db, incident.id)
    else:
        # Timeout or Invalid
        if retry < 3:
            # Loop
            next_retry = retry + 1
            # Re-generate menu TwiML manually as this endpoint does
            retry_chain = alert_routing.chain_for_incident(db, incident)
            next_name = "the next level"
            if retry_chain is not None:
                if level == 1: next_name = retry_chain.l2_name or "Level 2"
                elif level == 2: next_name = retry_chain.l3_name or "Level 3"

            action_url = f"/twilio/dtmf?incident_id={incident_id}&level={level}&retry={next_retry}"

            resp.say(f"Alert: {incident.title}. {incident.description}")
            keypad_timeout = retry_chain.keypad_timeout_sec if retry_chain else 8
            gather = resp.gather(num_digits=1, action=action_url, timeout=keypad_timeout)
            gather.say(f"Press 8 to acknowledge. Press 6 to escalate to {next_name}.")
            resp.redirect(action_url) # Redirect on timeout
            return Response(content=str(resp), media_type="application/xml")

        resp.say("Escalating.")
        resp.hangup()
        escalation.escalate_incident(db, incident.id)
        
    # Log
    log = models.CallLog(incident_id=incident.id, level=level, status="completed", digits=Digits, to_number="Unknown")
    db.add(log)
    db.commit()
    return Response(content=str(resp), media_type="application/xml")

@router.post("/status")
async def twilio_status(
    incident_id: str, 
    level: int, 
    CallStatus: str = Form(...), 
    CallSid: str = Form(...), 
    To: str = Form(...), 
    db: Session = Depends(get_db),
    background_tasks: BackgroundTasks = BackgroundTasks()
):
    from app.services import escalation
    import asyncio
    
    log = models.CallLog(incident_id=incident_id, call_sid=CallSid, to_number=To, level=level, status=CallStatus)
    db.add(log)
    db.commit()
    
    if CallStatus in ['busy', 'failed', 'no-answer', 'canceled']:
        # Resolve the chain to get the inter-level delay.
        incident = db.query(models.Incident).filter(models.Incident.id == incident_id).first()
        status_chain = alert_routing.chain_for_incident(db, incident) if incident else None
        if status_chain is not None:
            delay = status_chain.escalation_delay_sec or 0
            if delay > 0:
                print(f"Escalation delayed by {delay} seconds for Incident {incident_id}")
                background_tasks.add_task(delayed_escalation, incident_id, delay)
            else:
                escalation.escalate_incident(db, incident_id)
        else:
            # Fallback if policy not found
            escalation.escalate_incident(db, incident_id)
            
    return {"status": "ok"}

async def delayed_escalation(incident_id: str, delay: int):
    import asyncio
    from app.database import SessionLocal
    from app.services import escalation
    
    await asyncio.sleep(delay)
    
    # New DB session for background task
    db = SessionLocal()
    try:
        print(f"Executing delayed escalation for Incident {incident_id}")
        escalation.escalate_incident(db, incident_id)
    finally:
        db.close()
