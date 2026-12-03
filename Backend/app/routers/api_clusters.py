"""
Cluster CRUD, token rotation and user alignment.

Security note for this phase: the full RBAC middleware lands in phase 3. Until
then, read endpoints are open — matching the existing convention across
`/api/policies`, `/api/contacts` and the rest of the console API — but every
*mutation* here requires the console JWT that `api_auth` already issues. That is
not the finished permission model; it is a floor. An unauthenticated
rotate-token endpoint would let anyone reachable on the network silently break
alerting for a whole team, which is a materially worse exposure than the
unauthenticated CRUD that already exists.

`require_console_user` is written so the phase-3 change is a one-line swap to
`require_permission("cluster:rotate_token")`.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app import models
from app.database import get_db
from app.platform.models.cluster import Cluster, ClusterStatus, UserCluster
from app.platform.models.user import User, UserStatus
from app.services import audit, auth

router = APIRouter(prefix="/api/clusters", tags=["clusters"])


# --------------------------------------------------------------------------- #
# Auth floor (see module docstring)
# --------------------------------------------------------------------------- #

def require_console_user(
    authorization: str = Header(None),
    db: Session = Depends(get_db),
) -> models.User:
    """
    Require a valid console JWT for mutating operations.

    Phase 3 replaces this with `require_permission(...)` reading the matrix in
    `platform.core.permissions`; the call sites do not change shape.
    """
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")

    payload = auth.verify_access_token(authorization.split(" ", 1)[1])
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired session")

    user = db.query(models.User).filter(models.User.id == payload.get("sub")).first()
    if not user:
        raise HTTPException(status_code=401, detail="Invalid or expired session")
    return user


# --------------------------------------------------------------------------- #
# Schemas
# --------------------------------------------------------------------------- #

class ClusterChain(BaseModel):
    l1_name: Optional[str] = None
    l1_phone: Optional[str] = None
    l2_name: Optional[str] = None
    l2_phone: Optional[str] = None
    l3_name: Optional[str] = None
    l3_phone: Optional[str] = None
    twilio_from_number: Optional[str] = None
    ringing_timeout_sec: int = Field(default=20, ge=5, le=300)
    keypad_timeout_sec: int = Field(default=8, ge=3, le=60)
    escalation_delay_sec: int = Field(default=60, ge=0, le=3600)


class ClusterCreate(ClusterChain):
    name: str = Field(min_length=2, max_length=80, pattern=r"^[a-z0-9][a-z0-9_-]*$")
    display_name: str = Field(min_length=1, max_length=160)
    description: Optional[str] = None


class ClusterUpdate(BaseModel):
    display_name: Optional[str] = None
    description: Optional[str] = None
    l1_name: Optional[str] = None
    l1_phone: Optional[str] = None
    l2_name: Optional[str] = None
    l2_phone: Optional[str] = None
    l3_name: Optional[str] = None
    l3_phone: Optional[str] = None
    twilio_from_number: Optional[str] = None
    ringing_timeout_sec: Optional[int] = Field(default=None, ge=5, le=300)
    keypad_timeout_sec: Optional[int] = Field(default=None, ge=3, le=60)
    escalation_delay_sec: Optional[int] = Field(default=None, ge=0, le=3600)


class AlignUser(BaseModel):
    user_id: uuid.UUID
    is_primary: bool = False


CHAIN_FIELDS = (
    "l1_name", "l1_phone", "l2_name", "l2_phone", "l3_name", "l3_phone",
    "twilio_from_number", "ringing_timeout_sec", "keypad_timeout_sec",
    "escalation_delay_sec",
)


def _serialize(cluster: Cluster, *, aligned_users: int = 0, last_incident=None) -> dict:
    """
    Cluster as the console sees it.

    `token_hash` is never included, in any shape. `token_last4` is, so an
    operator can tell which token a Grafana contact point is holding without
    the value being recoverable.
    """
    return {
        "id": str(cluster.id),
        "name": cluster.name,
        "display_name": cluster.display_name,
        "description": cluster.description,
        "status": cluster.status,
        "l1_name": cluster.l1_name,
        "l1_phone": cluster.l1_phone,
        "l2_name": cluster.l2_name,
        "l2_phone": cluster.l2_phone,
        "l3_name": cluster.l3_name,
        "l3_phone": cluster.l3_phone,
        "twilio_from_number": cluster.twilio_from_number,
        "ringing_timeout_sec": cluster.ringing_timeout_sec,
        "keypad_timeout_sec": cluster.keypad_timeout_sec,
        "escalation_delay_sec": cluster.escalation_delay_sec,
        "token_last4": cluster.token_last4,
        "has_token": cluster.token_hash is not None,
        "token_rotated_at": cluster.token_rotated_at,
        "is_routable": cluster.is_routable,
        "aligned_users": aligned_users,
        "last_incident_at": last_incident,
        "created_at": cluster.created_at,
        "updated_at": cluster.updated_at,
    }


def _get_or_404(db: Session, cluster_id: str) -> Cluster:
    cluster = db.query(Cluster).filter(Cluster.id == cluster_id).first()
    if not cluster:
        raise HTTPException(status_code=404, detail="Cluster not found")
    return cluster


def _default_organization_id(db: Session) -> uuid.UUID:
    """
    The organization new clusters attach to.

    Single-org today. When a second organization exists this must come from the
    caller's own membership instead of being looked up — the phase-3 middleware
    resolves that, and this helper goes away.
    """
    from app.platform.models.organization import Organization

    org_id = db.query(Organization.id).order_by(Organization.created_at).limit(1).scalar()
    if org_id is None:
        raise HTTPException(
            status_code=500,
            detail="No organization exists. Run scripts/backfill_policies_to_clusters.py first.",
        )
    return org_id


# --------------------------------------------------------------------------- #
# Read
# --------------------------------------------------------------------------- #

@router.get("/")
def list_clusters(db: Session = Depends(get_db)):
    clusters = db.query(Cluster).order_by(Cluster.name).all()

    # Aggregate in two grouped queries rather than per-row lookups, so the list
    # page stays a constant number of round trips as clusters are added.
    user_counts = dict(
        db.query(UserCluster.cluster_id, func.count(UserCluster.user_id))
        .group_by(UserCluster.cluster_id)
        .all()
    )
    last_activity = dict(
        db.query(models.Incident.cluster_id, func.max(models.Incident.created_at))
        .filter(models.Incident.cluster_id.isnot(None))
        .group_by(models.Incident.cluster_id)
        .all()
    )

    return [
        _serialize(
            c,
            aligned_users=user_counts.get(c.id, 0),
            last_incident=last_activity.get(c.id),
        )
        for c in clusters
    ]


@router.get("/{cluster_id}")
def get_cluster(cluster_id: str, db: Session = Depends(get_db)):
    cluster = _get_or_404(db, cluster_id)
    aligned = db.query(func.count(UserCluster.user_id)).filter(
        UserCluster.cluster_id == cluster.id
    ).scalar()
    last = db.query(func.max(models.Incident.created_at)).filter(
        models.Incident.cluster_id == cluster.id
    ).scalar()
    return _serialize(cluster, aligned_users=aligned or 0, last_incident=last)


@router.get("/{cluster_id}/users")
def list_cluster_users(cluster_id: str, db: Session = Depends(get_db)):
    _get_or_404(db, cluster_id)
    rows = (
        db.query(User, UserCluster.is_primary)
        .join(UserCluster, UserCluster.user_id == User.id)
        .filter(UserCluster.cluster_id == cluster_id)
        .order_by(User.full_name)
        .all()
    )
    return [
        {
            "id": str(u.id),
            "name": u.full_name,
            "email": u.email,
            "phone": u.phone,
            "role": u.role,
            "status": u.status,
            "is_primary": is_primary,
        }
        for u, is_primary in rows
    ]


# --------------------------------------------------------------------------- #
# Write
# --------------------------------------------------------------------------- #

@router.post("/", status_code=201)
def create_cluster(
    payload: ClusterCreate,
    request: Request,
    db: Session = Depends(get_db),
    actor: models.User = Depends(require_console_user),
):
    """
    Create a cluster and mint its Grafana token.

    The plaintext token is returned in this response and nowhere else, ever.
    Only its SHA-256 hash and last four characters are persisted, so there is
    no code path — not even a superadmin one — that can retrieve it later. The
    only recovery is rotation, which is why that endpoint exists.
    """
    if db.query(Cluster).filter(Cluster.name == payload.name).first():
        raise HTTPException(status_code=409, detail=f"Cluster '{payload.name}' already exists")

    raw_token = auth.generate_token()
    cluster = Cluster(
        organization_id=_default_organization_id(db),
        name=payload.name,
        display_name=payload.display_name,
        description=payload.description,
        status=ClusterStatus.ACTIVE.value,
        token_hash=auth.hash_token(raw_token),
        token_last4=raw_token[-4:],
        **{f: getattr(payload, f) for f in CHAIN_FIELDS},
    )
    db.add(cluster)
    db.flush()

    audit.record(
        db,
        action=audit.CLUSTER_CREATED,
        target_type="cluster",
        target_id=cluster.id,
        metadata={"name": cluster.name, "display_name": cluster.display_name},
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(cluster)

    body = _serialize(cluster)
    body["token"] = raw_token
    body["token_warning"] = (
        "Copy this token now. It is stored only as a hash and cannot be shown again. "
        "If you lose it, rotate the token and update your Grafana contact point."
    )
    return body


@router.patch("/{cluster_id}")
def update_cluster(
    cluster_id: str,
    payload: ClusterUpdate,
    request: Request,
    db: Session = Depends(get_db),
    actor: models.User = Depends(require_console_user),
):
    cluster = _get_or_404(db, cluster_id)
    changes = payload.model_dump(exclude_unset=True)

    before = {k: getattr(cluster, k) for k in changes}
    for field, value in changes.items():
        setattr(cluster, field, value)

    changed = audit.diff(before, changes)
    if changed:
        audit.record(
            db,
            action=audit.CLUSTER_UPDATED,
            target_type="cluster",
            target_id=cluster.id,
            metadata=changed,
            ip_address=request.client.host if request.client else None,
        )
    db.commit()
    db.refresh(cluster)
    return _serialize(cluster)


@router.post("/{cluster_id}/rotate-token")
def rotate_token(
    cluster_id: str,
    request: Request,
    db: Session = Depends(get_db),
    actor: models.User = Depends(require_console_user),
):
    """
    Mint a new token and invalidate the old one immediately.

    There is no grace period on purpose: two valid tokens for one cluster means
    a leaked token stays live while everyone assumes it was revoked. The
    consequence is that Grafana delivery fails until the contact point is
    updated, which the response says explicitly.
    """
    cluster = _get_or_404(db, cluster_id)

    raw_token = auth.generate_token()
    cluster.token_hash = auth.hash_token(raw_token)
    cluster.token_last4 = raw_token[-4:]
    cluster.token_rotated_at = datetime.now(timezone.utc)

    audit.record(
        db,
        action=audit.CLUSTER_TOKEN_ROTATED,
        target_type="cluster",
        target_id=cluster.id,
        # The token itself is never recorded — only that a rotation happened.
        metadata={"name": cluster.name, "new_last4": cluster.token_last4},
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(cluster)

    body = _serialize(cluster)
    body["token"] = raw_token
    body["token_warning"] = (
        "The previous token stopped working immediately. Update this cluster's "
        "Grafana contact point now, or its alerts will fail to deliver."
    )
    return body


@router.post("/{cluster_id}/status")
def set_status(
    cluster_id: str,
    status: str,
    request: Request,
    db: Session = Depends(get_db),
    actor: models.User = Depends(require_console_user),
):
    """Enable or disable a cluster. Disabling never deletes history."""
    if status not in (ClusterStatus.ACTIVE.value, ClusterStatus.DISABLED.value):
        raise HTTPException(status_code=422, detail="status must be 'active' or 'disabled'")

    cluster = _get_or_404(db, cluster_id)
    previous, cluster.status = cluster.status, status

    audit.record(
        db,
        action=audit.CLUSTER_DISABLED if status == ClusterStatus.DISABLED.value
        else audit.CLUSTER_ENABLED,
        target_type="cluster",
        target_id=cluster.id,
        metadata={"name": cluster.name, "status": {"from": previous, "to": status}},
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(cluster)
    return _serialize(cluster)


@router.post("/{cluster_id}/users", status_code=201)
def align_user(
    cluster_id: str,
    payload: AlignUser,
    request: Request,
    db: Session = Depends(get_db),
    actor: models.User = Depends(require_console_user),
):
    """
    Align an *existing* user to this cluster.

    This deliberately takes a `user_id`, not an email. Accepting an email and
    creating the account on the fly would turn cluster management into a way to
    mint identities, which is the one thing that must stay behind the superadmin
    provisioning and access-request flows.
    """
    cluster = _get_or_404(db, cluster_id)

    user = db.query(User).filter(User.id == payload.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.status != UserStatus.ACTIVE.value:
        raise HTTPException(
            status_code=409,
            detail=f"User is {user.status.lower()}; only active users can be aligned",
        )

    existing = db.query(UserCluster).filter(
        UserCluster.cluster_id == cluster.id, UserCluster.user_id == user.id
    ).first()
    if existing:
        raise HTTPException(status_code=409, detail="User is already aligned to this cluster")

    db.add(UserCluster(user_id=user.id, cluster_id=cluster.id, is_primary=payload.is_primary))
    audit.record(
        db,
        action=audit.CLUSTER_USER_ALIGNED,
        actor_user_id=None,
        target_type="cluster",
        target_id=cluster.id,
        metadata={"user_id": str(user.id), "email": user.email, "role": user.role},
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    return {"status": "aligned", "user_id": str(user.id), "cluster_id": str(cluster.id)}


@router.delete("/{cluster_id}/users/{user_id}")
def remove_user(
    cluster_id: str,
    user_id: str,
    request: Request,
    db: Session = Depends(get_db),
    actor: models.User = Depends(require_console_user),
):
    cluster = _get_or_404(db, cluster_id)
    membership = db.query(UserCluster).filter(
        UserCluster.cluster_id == cluster.id, UserCluster.user_id == user_id
    ).first()
    if not membership:
        raise HTTPException(status_code=404, detail="User is not aligned to this cluster")

    db.delete(membership)
    audit.record(
        db,
        action=audit.CLUSTER_USER_REMOVED,
        target_type="cluster",
        target_id=cluster.id,
        metadata={"user_id": str(user_id)},
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    return {"status": "removed"}


# --------------------------------------------------------------------------- #
# User picker
# --------------------------------------------------------------------------- #

@router.get("/{cluster_id}/available-users")
def available_users(cluster_id: str, q: str = "", db: Session = Depends(get_db)):
    """
    Active users not yet aligned to this cluster.

    Backs the "Add User" picker. It returns only existing accounts — there is
    intentionally no create-by-email path here, so cluster management can never
    become a route to minting an identity.
    """
    _get_or_404(db, cluster_id)

    aligned = db.query(UserCluster.user_id).filter(UserCluster.cluster_id == cluster_id)

    query = db.query(User).filter(
        User.status == UserStatus.ACTIVE.value,
        User.deleted_at.is_(None),
        User.id.notin_(aligned),
    )
    if q:
        pattern = f"%{q}%"
        query = query.filter((User.full_name.ilike(pattern)) | (User.email.ilike(pattern)))

    return [
        {
            "id": str(u.id),
            "name": u.full_name,
            "email": u.email,
            "role": u.role,
        }
        for u in query.order_by(User.full_name).limit(25).all()
    ]
