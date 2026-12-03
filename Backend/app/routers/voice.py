from fastapi import APIRouter, Depends, Request, Form
from sqlalchemy.orm import Session
from app.database import get_db
from app import models
from app.services import twilio_client, escalation
from fastapi.responses import Response

router = APIRouter(prefix="/voice", tags=["voice"])

@router.post("/start/{incident_id}")
async def voice_start(incident_id: int, request: Request, db: Session = Depends(get_db)):
    incident = db.query(models.Incident).filter(models.Incident.id == incident_id).first()
    if not incident:
        return Response(content=str(twilio_client.VoiceResponse().hangup()), media_type="application/xml")
    
    # Get DTMF timeout from policy
    policy = incident.policy
    dtmf_timeout = policy.dtmf_timeout_sec if policy else 15
    action_url = f"/voice/dtmf/{incident_id}?retry=0"
    
    twiml = twilio_client.generate_incident_twiml(incident.description, action_url, dtmf_timeout)
    return Response(content=twiml, media_type="application/xml")

@router.post("/dtmf/{incident_id}")
async def voice_dtmf(incident_id: int, retry: int = 0, Digits: str = Form(None), db: Session = Depends(get_db)):
    # Digits can be None if timeout occurred (redirected here)
    
    if Digits == '8':
        escalation.handle_ack(db, incident_id, phone_number="User (DTMF)")
        twiml = twilio_client.generate_ack_twiml()
    elif Digits == '6':
        escalation.handle_escalation_request(db, incident_id)
        twiml = twilio_client.generate_escalated_twiml()
    else:
        # Timeout or invalid
        if retry < 3:
            # Loop the menu
            incident = db.query(models.Incident).filter(models.Incident.id == incident_id).first()
            if incident:
                # Get Policy Timeout
                policy = incident.policy
                dtmf_timeout = policy.dtmf_timeout_sec if policy else 15
                
                next_retry = retry + 1
                action_url = f"/voice/dtmf/{incident_id}?retry={next_retry}"
                twiml = twilio_client.generate_incident_twiml(incident.description, action_url, dtmf_timeout)
                return Response(content=twiml, media_type="application/xml")

        # Exhausted retries
        print(f"DTMF Timeout or Invalid ({Digits}) for incident {incident_id}. Escalating after {retry} retries.")
        escalation.handle_escalation_request(db, incident_id)
        twiml = twilio_client.generate_escalated_twiml()
        
    return Response(content=twiml, media_type="application/xml")

@router.post("/status/{incident_id}/{level}")
async def voice_status(incident_id: int, level: int, CallStatus: str = Form(...), db: Session = Depends(get_db)):
    escalation.process_call_status(db, incident_id, level, CallStatus)
    return {"status": "ok"}
