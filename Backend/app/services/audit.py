"""
Audit logging for privileged mutations.

Deliberately tiny and synchronous. An audit trail that can be lost to a failed
background job is not an audit trail, so writes go into the same session and
therefore the same transaction as the change they describe: if the mutation
commits, its audit row commits with it, and if it rolls back so does the row.

Never pass a raw token, password or OTP in `metadata`. The whole point of
hashing those at rest is defeated if they turn up in this table.
"""
from __future__ import annotations

import logging
from typing import Any
from uuid import UUID

from sqlalchemy.orm import Session

from app.platform.models.governance import AuditLog

logger = logging.getLogger(__name__)


# --- Action names. Kept as constants so a typo is an ImportError, and so the
# set of auditable actions is greppable from one place.
CLUSTER_CREATED = "CLUSTER_CREATED"
CLUSTER_UPDATED = "CLUSTER_UPDATED"
CLUSTER_DISABLED = "CLUSTER_DISABLED"
CLUSTER_ENABLED = "CLUSTER_ENABLED"
CLUSTER_TOKEN_ROTATED = "CLUSTER_TOKEN_ROTATED"
CLUSTER_USER_ALIGNED = "CLUSTER_USER_ALIGNED"
CLUSTER_USER_REMOVED = "CLUSTER_USER_REMOVED"
USER_CREATED = "USER_CREATED"
ROLE_CHANGED = "ROLE_CHANGED"
ACCESS_REQUEST_APPROVED = "ACCESS_REQUEST_APPROVED"
ACCESS_REQUEST_REJECTED = "ACCESS_REQUEST_REJECTED"


def record(
    db: Session,
    *,
    action: str,
    actor_user_id: UUID | None = None,
    target_type: str | None = None,
    target_id: str | None = None,
    metadata: dict[str, Any] | None = None,
    ip_address: str | None = None,
) -> AuditLog:
    """
    Append an audit row to the current transaction.

    Not committed here — the caller's commit covers it, which is what keeps the
    log consistent with the change it describes.
    """
    entry = AuditLog(
        actor_user_id=actor_user_id,
        action=action,
        target_type=target_type,
        target_id=str(target_id) if target_id is not None else None,
        audit_metadata=metadata,
        ip_address=ip_address,
    )
    db.add(entry)
    logger.info(
        "audit action=%s actor=%s target=%s/%s",
        action,
        actor_user_id,
        target_type,
        target_id,
    )
    return entry


def diff(before: dict[str, Any], after: dict[str, Any]) -> dict[str, Any]:
    """
    Before/after pairs for the fields that actually changed.

    Only changed keys are recorded — a full snapshot of every field on every
    edit makes the interesting change impossible to spot when reading the log
    back during an investigation.
    """
    changed: dict[str, Any] = {}
    for key, new_value in after.items():
        old_value = before.get(key)
        if old_value != new_value:
            changed[key] = {"from": old_value, "to": new_value}
    return changed
