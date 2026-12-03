"""Access requests, OTP codes and audit logs — the user-lifecycle support tables."""
from __future__ import annotations

import enum
import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Uuid,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from ..db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class AccessRequestStatus(str, enum.Enum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class OtpPurpose(str, enum.Enum):
    EMAIL_VERIFICATION = "EMAIL_VERIFICATION"
    PASSWORD_RESET = "PASSWORD_RESET"
    LOGIN_2FA = "LOGIN_2FA"


class AccessRequest(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """
    A self-registered user asking for a role and a cluster.

    Created automatically the moment email verification succeeds — the user does
    not perform a separate "request access" step, because a verified account
    with no pending request is an account nobody will ever look at.

    `requested_role` and `requested_cluster` are both nullable on purpose: a new
    joiner frequently does not know which of PSE/TPM/PSM they should be, and
    forcing a guess produces worse data than an empty field plus a note.
    """

    __tablename__ = "access_requests"
    __table_args__ = (
        CheckConstraint(
            "status IN ('PENDING', 'APPROVED', 'REJECTED')",
            name="status_valid",
        ),
        Index("ix_access_requests_status_created", "status", "created_at"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )

    requested_role: Mapped[str | None] = mapped_column(String(20))
    requested_cluster: Mapped[str | None] = mapped_column(String(80))
    note: Mapped[str | None] = mapped_column(Text)

    status: Mapped[str] = mapped_column(
        String(20),
        default=AccessRequestStatus.PENDING.value,
        server_default=AccessRequestStatus.PENDING.value,
        nullable=False,
    )

    reviewed_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL")
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    review_reason: Mapped[str | None] = mapped_column(Text)


class OtpCode(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """
    A one-time code, stored only as a hash.

    Codes are short (6 digits), so the stored value is a hash for the same
    reason the policy API tokens are: a database disclosure must not hand an
    attacker a working credential. `attempt_count` bounds online guessing, which
    is the attack a 6-digit secret is actually exposed to.
    """

    __tablename__ = "otp_codes"
    __table_args__ = (
        CheckConstraint(
            "purpose IN ('EMAIL_VERIFICATION', 'PASSWORD_RESET', 'LOGIN_2FA')",
            name="purpose_valid",
        ),
        Index("ix_otp_codes_user_purpose", "user_id", "purpose"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )

    code_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    purpose: Mapped[str] = mapped_column(String(32), nullable=False)

    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    attempt_count: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )


class AuditLog(UUIDPrimaryKeyMixin, Base):
    """
    Append-only record of privileged mutations.

    `actor_user_id` is nullable because system actions (backfills, scheduled
    jobs, the bootstrap seed) have no human actor, and attributing them to a
    person would be a lie in the one table that must not contain lies.

    There is intentionally no `updated_at`: audit rows are never modified.
    """

    __tablename__ = "audit_logs"
    __table_args__ = (
        Index("ix_audit_logs_target", "target_type", "target_id"),
        Index("ix_audit_logs_action_created", "action", "created_at"),
    )

    actor_user_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), index=True
    )

    action: Mapped[str] = mapped_column(String(64), nullable=False)
    target_type: Mapped[str | None] = mapped_column(String(64))
    target_id: Mapped[str | None] = mapped_column(String(64))

    # Before/after values where relevant. JSONB so the column stays queryable.
    audit_metadata: Mapped[dict | None] = mapped_column("metadata", JSONB)

    # Useful for tracing an action back to a request without joining logs.
    ip_address: Mapped[str | None] = mapped_column(String(45))

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
