from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.orm import Session
from app.database import get_db
from app import schemas
from app.services import alert_routing, escalation

router = APIRouter(prefix="/api", tags=["api"])


def verify_auth_header(
    authorization: str = Header(None),
    db: Session = Depends(get_db),
) -> alert_routing.EscalationChain:
    """
    Resolve the Grafana bearer token to an escalation chain.

    The status codes are unchanged from the policy-only implementation — 401 for
    a missing or malformed header, 403 for a token that resolves to nothing —
    because Grafana's contact point treats them differently on retry and those
    semantics are already configured in production.

    A disabled cluster also returns 403, but with a distinguishable message: a
    responder debugging a missing page needs to know the difference between
    "that token is wrong" and "someone turned this cluster off".
    """
    if not authorization:
        raise HTTPException(status_code=401, detail="Missing Authorization Header")

    parts = authorization.split(" ")
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise HTTPException(status_code=401, detail="Invalid Authorization Header Format")

    try:
        chain = alert_routing.resolve_alert_target(db, parts[1])
    except alert_routing.ClusterDisabledError as exc:
        raise HTTPException(
            status_code=403,
            detail=f"Cluster '{exc.cluster.name}' is disabled and is not accepting alerts",
        ) from exc

    if chain is None:
        raise HTTPException(status_code=403, detail="Invalid Token")

    return chain


@router.post("/incidents", status_code=201)
def create_incident_api(
    payload: schemas.IncidentPayload,
    chain: alert_routing.EscalationChain = Depends(verify_auth_header),
    db: Session = Depends(get_db),
):
    # Determine Source
    source = payload.source if hasattr(payload, 'source') else "boltic"

    # Trigger via Engine. The chain carries whichever of cluster_id / policy_id
    # applies, so the incident is attributed correctly from either path.
    incident = escalation.trigger_incident(
        db=db,
        chain=chain,
        title=payload.title,
        description=payload.description,
        source=source,
        severity=payload.severity,
        payload=payload.dict()
    )

    return {"id": incident.id, "status": "triggered"}
