"""Clusters: the tenant/business-unit level between an organization and its policies."""
from __future__ import annotations

import enum
import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Uuid,
)
from sqlalchemy import false as sa_false
from sqlalchemy.orm import Mapped, mapped_column

from ..db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class ClusterStatus(str, enum.Enum):
    ACTIVE = "active"
    DISABLED = "disabled"


class Cluster(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """
    A tenant / business unit (e.g. "sng", "tira") *and* its escalation chain.

    The cluster absorbed the old `escalation_policies` table: one cluster is one
    L1→L2→L3 chain behind one Grafana webhook token. That collapse removed a
    layer of indirection nobody was using — every policy had exactly one owning
    team, and every team had exactly one policy.

    If a cluster ever needs several chains (different services inside "sng"
    wanting different rotations), the escape hatch is to reintroduce a child
    table and have `services.alert_routing.resolve_alert_target` return the
    matching chain. Nothing outside that one function assumes chain-per-cluster
    is 1:1, which is what keeps that door open.

    Disabling a cluster stops it accepting *new* incidents but never deletes
    history — reporting reads straight through disabled clusters, so this is a
    status flag rather than a soft-delete.
    """

    __tablename__ = "clusters"
    __table_args__ = (
        CheckConstraint(
            "status IN ('active', 'disabled')",
            name="status_valid",
        ),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("organizations.id", ondelete="CASCADE"), index=True, nullable=False
    )

    # Short machine name used in URLs, tokens and operator shorthand.
    name: Mapped[str] = mapped_column(String(80), unique=True, index=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str | None] = mapped_column(String(500))

    status: Mapped[str] = mapped_column(
        String(20),
        default=ClusterStatus.ACTIVE.value,
        server_default=ClusterStatus.ACTIVE.value,
        nullable=False,
    )

    # --- Escalation chain (absorbed from escalation_policies) ---------------
    # Nullable through the migration window: a cluster created before the
    # backfill has no chain yet, and an incomplete chain must not stop the row
    # from existing. `alert_routing` treats a cluster with no l1_phone as
    # unroutable and falls back to the legacy policy.
    l1_name: Mapped[str | None] = mapped_column(String(160))
    l1_phone: Mapped[str | None] = mapped_column(String(32))
    l2_name: Mapped[str | None] = mapped_column(String(160))
    l2_phone: Mapped[str | None] = mapped_column(String(32))
    l3_name: Mapped[str | None] = mapped_column(String(160))
    l3_phone: Mapped[str | None] = mapped_column(String(32))

    twilio_from_number: Mapped[str | None] = mapped_column(String(32))

    # --- Grafana webhook credential -----------------------------------------
    # Same storage rule as the policy token it replaces: SHA-256 hash plus the
    # last four characters for display. The plaintext is shown to the creator
    # once, at generation time, and is not recoverable afterwards — only
    # re-rollable via the rotate endpoint.
    token_hash: Mapped[str | None] = mapped_column(String(255), index=True)
    token_last4: Mapped[str | None] = mapped_column(String(8))
    token_rotated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    # --- Timing -------------------------------------------------------------
    # Named as the product names them. The legacy policy columns were
    # `ring_timeout_sec` / `dtmf_timeout_sec`; these are new columns on a new
    # table, so this is a fresh name rather than a rename of a live column.
    ringing_timeout_sec: Mapped[int] = mapped_column(
        Integer, default=20, server_default="20", nullable=False
    )
    keypad_timeout_sec: Mapped[int] = mapped_column(
        Integer, default=8, server_default="8", nullable=False
    )
    escalation_delay_sec: Mapped[int] = mapped_column(
        Integer, default=60, server_default="60", nullable=False
    )

    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL")
    )

    @property
    def is_routable(self) -> bool:
        """A cluster can receive alerts once it has a token and someone to ring."""
        return bool(self.token_hash and self.l1_phone)


class UserCluster(TimestampMixin, Base):
    """
    Cluster membership. A user may support more than one cluster.

    Which roles are *allowed* multiple clusters is a policy question answered by
    `MULTI_CLUSTER_ROLES` in `platform.core.permissions`, not by this table —
    the join table stays permissive so the rule can change without a migration.
    """

    # Uniqueness on (user_id, cluster_id) comes from the composite primary key
    # below; a separate UNIQUE constraint would just be a second index on the
    # same pair.
    __tablename__ = "user_clusters"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    cluster_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("clusters.id", ondelete="CASCADE"), primary_key=True
    )

    # Exactly one membership per user should carry this; used to pick a default
    # cluster context on login rather than to grant extra permissions.
    is_primary: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default=sa_false(), nullable=False
    )
