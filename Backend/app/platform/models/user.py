from __future__ import annotations

import enum
import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Uuid,
)
from sqlalchemy import false as sa_false
from sqlalchemy.orm import Mapped, mapped_column

from ..db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class UserRole(str, enum.Enum):
    """
    Organisational role. Drives the permission matrix in
    `platform.core.permissions` — this enum is the only place role names are
    defined, so a typo becomes an ImportError rather than a silent denial.
    """

    SUPERADMIN = "SUPERADMIN"
    PSE = "PSE"
    TPM = "TPM"
    PSM = "PSM"
    DEV = "DEV"
    SRE = "SRE"
    DEVOPS = "DEVOPS"
    TOPS = "TOPS"


class UserStatus(str, enum.Enum):
    """
    Account lifecycle.

    Only ACTIVE may log in. The two PENDING states are distinct because they
    need different responses: PENDING_VERIFICATION is fixed by the user (enter
    the OTP), PENDING_APPROVAL can only be fixed by a superadmin. Collapsing
    them would make it impossible to tell a user which one applies to them.
    """

    PENDING_VERIFICATION = "PENDING_VERIFICATION"
    PENDING_APPROVAL = "PENDING_APPROVAL"
    ACTIVE = "ACTIVE"
    DISABLED = "DISABLED"


_ROLE_VALUES = ", ".join(f"'{r.value}'" for r in UserRole)
_STATUS_VALUES = ", ".join(f"'{s.value}'" for s in UserStatus)


class User(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "users"
    __table_args__ = (
        Index("ix_users_org_status", "organization_id", "status"),
        CheckConstraint(f"role IS NULL OR role IN ({_ROLE_VALUES})", name="role_valid"),
        CheckConstraint(f"status IN ({_STATUS_VALUES})", name="status_valid"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("organizations.id", ondelete="CASCADE"), index=True, nullable=False
    )
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(32))
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)

    # Null until a superadmin approves the access request and assigns one. A
    # user with a verified email but no role is exactly the "awaiting approval"
    # state, so this nullability is load-bearing, not laziness.
    role: Mapped[str | None] = mapped_column(String(20), index=True)

    status: Mapped[str] = mapped_column(
        String(24),
        default=UserStatus.PENDING_VERIFICATION.value,
        server_default=UserStatus.PENDING_VERIFICATION.value,
        nullable=False,
    )

    email_verified: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default=sa_false(), nullable=False
    )
    email_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    # Null when self-registered; otherwise the superadmin who provisioned them.
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL")
    )

    # Set on superadmin-provisioned accounts and after a password reset, so the
    # temporary credential cannot become a permanent one.
    must_change_password: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default=sa_false(), nullable=False
    )

    # Lockout policy
    failed_login_count: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
