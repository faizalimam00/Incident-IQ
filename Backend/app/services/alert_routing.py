"""
Alert routing: turning a webhook bearer token into the chain to ring.

This module is the *only* place that knows how a token maps to an escalation
chain, and the only place that knows a chain can come from either a cluster or a
legacy escalation policy. Everything downstream — the webhook handler, the
escalation engine, the Twilio callbacks — works with the normalised
`EscalationChain` and never branches on which table it came from.

Two reasons it is shaped this way:

1.  **The deprecation window.** Clusters absorbed escalation policies, but the
    old table still holds live tokens until the backfill is confirmed. Resolution
    tries clusters first and falls back to policies, logging a warning on the
    fallback so an un-backfilled token is visible in logs rather than silently
    404-ing a real page.

2.  **The v2 escape hatch.** If a cluster ever needs more than one chain, that
    change lands inside `resolve_alert_target` and nowhere else. Nothing outside
    this module assumes one chain per cluster.
"""
from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Literal
from uuid import UUID

from sqlalchemy.orm import Session

from app import models
from app.platform.models.cluster import Cluster, ClusterStatus
from app.services import auth

logger = logging.getLogger(__name__)


class ClusterDisabledError(Exception):
    """Raised when a token resolves to a cluster that is not accepting alerts."""

    def __init__(self, cluster: Cluster):
        self.cluster = cluster
        super().__init__(f"Cluster '{cluster.name}' is disabled")


@dataclass(frozen=True)
class EscalationChain:
    """
    A normalised L1→L2→L3 chain, from whichever table owns it.

    Frozen because callers should never mutate a resolved chain — edits go
    through the cluster CRUD API, which writes to the row and re-resolves.
    """

    source: Literal["cluster", "policy"]
    cluster_id: UUID | None
    policy_id: str | None
    name: str

    l1_name: str | None
    l1_phone: str | None
    l2_name: str | None
    l2_phone: str | None
    l3_name: str | None
    l3_phone: str | None

    twilio_from_number: str | None
    ringing_timeout_sec: int
    keypad_timeout_sec: int
    escalation_delay_sec: int

    def phone_for_level(self, level: int) -> str | None:
        return {1: self.l1_phone, 2: self.l2_phone, 3: self.l3_phone}.get(level)

    def name_for_level(self, level: int) -> str | None:
        return {1: self.l1_name, 2: self.l2_name, 3: self.l3_name}.get(level)

    def responder_label(self, level: int) -> str:
        """Who acknowledged, for the incident timeline. Never returns empty."""
        return self.name_for_level(level) or self.phone_for_level(level) or f"Level {level}"

    @classmethod
    def from_cluster(cls, cluster: Cluster) -> EscalationChain:
        return cls(
            source="cluster",
            cluster_id=cluster.id,
            policy_id=None,
            name=cluster.display_name or cluster.name,
            l1_name=cluster.l1_name,
            l1_phone=cluster.l1_phone,
            l2_name=cluster.l2_name,
            l2_phone=cluster.l2_phone,
            l3_name=cluster.l3_name,
            l3_phone=cluster.l3_phone,
            twilio_from_number=cluster.twilio_from_number,
            ringing_timeout_sec=cluster.ringing_timeout_sec or 20,
            keypad_timeout_sec=cluster.keypad_timeout_sec or 8,
            escalation_delay_sec=cluster.escalation_delay_sec or 60,
        )

    @classmethod
    def from_policy(cls, policy: models.EscalationPolicy) -> EscalationChain:
        # The legacy column names differ (`ring_`/`dtmf_`); this is the one
        # place that translation happens.
        return cls(
            source="policy",
            cluster_id=policy.cluster_id,
            policy_id=policy.id,
            name=policy.name or "Escalation policy",
            l1_name=policy.l1_name,
            l1_phone=policy.l1_phone,
            l2_name=policy.l2_name,
            l2_phone=policy.l2_phone,
            l3_name=policy.l3_name,
            l3_phone=policy.l3_phone,
            twilio_from_number=policy.twilio_from_number,
            ringing_timeout_sec=policy.ring_timeout_sec or 20,
            keypad_timeout_sec=policy.dtmf_timeout_sec or 8,
            escalation_delay_sec=policy.escalation_delay_sec or 60,
        )


def resolve_alert_target(db: Session, raw_token: str) -> EscalationChain | None:
    """
    Resolve an inbound webhook token to the chain that should be rung.

    Returns None when the token matches nothing. Raises `ClusterDisabledError`
    when it matches a disabled cluster — the caller distinguishes the two,
    because "unknown token" and "you turned this off" deserve different
    responses to whoever is debugging a missing page.

    The token is never logged, in any branch.
    """
    token_hash = auth.hash_token(raw_token)

    cluster = (
        db.query(Cluster)
        .filter(Cluster.token_hash == token_hash)
        .first()
    )
    if cluster is not None:
        if cluster.status != ClusterStatus.ACTIVE.value:
            raise ClusterDisabledError(cluster)
        return EscalationChain.from_cluster(cluster)

    # Legacy path. Still live until the backfill is confirmed complete and
    # `escalation_policies` is dropped.
    policy = (
        db.query(models.EscalationPolicy)
        .filter(models.EscalationPolicy.api_token_hash == token_hash)
        .first()
    )
    if policy is not None:
        logger.warning(
            "Alert resolved via deprecated escalation_policies path "
            "(policy_id=%s, name=%s). This token has not been migrated to a "
            "cluster; run scripts/backfill_policies_to_clusters.py.",
            policy.id,
            policy.name,
        )
        return EscalationChain.from_policy(policy)

    return None


def chain_for_incident(db: Session, incident: models.Incident) -> EscalationChain | None:
    """
    The chain to use when escalating an existing incident.

    Prefers the incident's cluster, falling back to its originating policy. The
    preference order matches `resolve_alert_target`, so an incident escalates
    through the same chain that accepted it — including for incidents created
    before the cluster migration, whose cluster was backfilled from that very
    policy.
    """
    if incident.cluster_id is not None:
        cluster = db.query(Cluster).filter(Cluster.id == incident.cluster_id).first()
        # A cluster with no L1 is not a usable chain — fall through to the
        # policy rather than ringing nobody.
        if cluster is not None and cluster.l1_phone:
            return EscalationChain.from_cluster(cluster)

    if incident.policy_id is not None:
        policy = (
            db.query(models.EscalationPolicy)
            .filter(models.EscalationPolicy.id == incident.policy_id)
            .first()
        )
        if policy is not None:
            return EscalationChain.from_policy(policy)

    logger.error(
        "Incident %s has no resolvable escalation chain "
        "(cluster_id=%s, policy_id=%s)",
        incident.id,
        incident.cluster_id,
        incident.policy_id,
    )
    return None
