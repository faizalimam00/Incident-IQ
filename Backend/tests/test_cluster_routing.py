"""
Tests for cluster-based alert routing and token rotation.

The property under test throughout: a Grafana token keeps working. It resolves
to a cluster once migrated, still resolves to a policy while it is not, and
stops resolving the instant it is rotated or its cluster is disabled.
"""
from __future__ import annotations

import uuid

import pytest
from sqlalchemy import text

from app import models
from app.platform.models.cluster import Cluster, ClusterStatus
from app.services import alert_routing, auth


@pytest.fixture()
def organization_id(db_session):
    org_id = uuid.uuid4()
    db_session.execute(
        text(
            "INSERT INTO organizations (id, name, slug, timezone, is_active) "
            "VALUES (:id, 'Test Org', :slug, 'UTC', true)"
        ),
        {"id": org_id, "slug": f"org-{org_id.hex[:8]}"},
    )
    db_session.flush()
    return org_id


def make_cluster(db_session, organization_id, *, name=None, token=None, **overrides):
    raw = token or auth.generate_token()
    cluster = Cluster(
        organization_id=organization_id,
        name=name or f"c-{uuid.uuid4().hex[:8]}",
        display_name=overrides.pop("display_name", "Test Cluster"),
        status=overrides.pop("status", ClusterStatus.ACTIVE.value),
        l1_name=overrides.pop("l1_name", "On-call engineer"),
        l1_phone=overrides.pop("l1_phone", "+15551110001"),
        l2_name=overrides.pop("l2_name", "Platform lead"),
        l2_phone=overrides.pop("l2_phone", "+15551110002"),
        l3_name=overrides.pop("l3_name", "Head of engineering"),
        l3_phone=overrides.pop("l3_phone", "+15551110003"),
        ringing_timeout_sec=overrides.pop("ringing_timeout_sec", 20),
        keypad_timeout_sec=overrides.pop("keypad_timeout_sec", 8),
        escalation_delay_sec=overrides.pop("escalation_delay_sec", 60),
        token_hash=auth.hash_token(raw),
        token_last4=raw[-4:],
        **overrides,
    )
    db_session.add(cluster)
    db_session.flush()
    return cluster, raw


class TestTokenResolution:
    def test_cluster_token_resolves_to_cluster_chain(self, db_session, organization_id):
        cluster, raw = make_cluster(db_session, organization_id)

        chain = alert_routing.resolve_alert_target(db_session, raw)

        assert chain is not None
        assert chain.source == "cluster"
        assert chain.cluster_id == cluster.id
        assert chain.policy_id is None
        assert chain.phone_for_level(1) == "+15551110001"
        assert chain.phone_for_level(3) == "+15551110003"

    def test_legacy_policy_token_still_resolves(self, db_session, organization_id):
        """A token the backfill has not reached must keep paging."""
        raw = auth.generate_token()
        db_session.add(
            models.EscalationPolicy(
                id=str(uuid.uuid4()),
                name="Unmigrated",
                l1_phone="+15559990001",
                l1_name="Legacy L1",
                ring_timeout_sec=25,
                dtmf_timeout_sec=9,
                escalation_delay_sec=45,
                api_token_hash=auth.hash_token(raw),
                token_last4=raw[-4:],
            )
        )
        db_session.flush()

        chain = alert_routing.resolve_alert_target(db_session, raw)

        assert chain is not None
        assert chain.source == "policy"
        assert chain.phone_for_level(1) == "+15559990001"
        # The legacy column names are translated in exactly one place.
        assert chain.ringing_timeout_sec == 25
        assert chain.keypad_timeout_sec == 9
        assert chain.escalation_delay_sec == 45

    def test_cluster_wins_when_both_hold_the_same_token(self, db_session, organization_id):
        """
        During the deprecation window a token exists on both rows. The cluster
        must win, or the backfill would have no effect on live traffic.
        """
        raw = auth.generate_token()
        cluster, _ = make_cluster(db_session, organization_id, token=raw)
        db_session.add(
            models.EscalationPolicy(
                id=str(uuid.uuid4()),
                name="Same token, legacy row",
                l1_phone="+15559990009",
                api_token_hash=auth.hash_token(raw),
                token_last4=raw[-4:],
            )
        )
        db_session.flush()

        chain = alert_routing.resolve_alert_target(db_session, raw)

        assert chain.source == "cluster"
        assert chain.cluster_id == cluster.id

    def test_unknown_token_resolves_to_nothing(self, db_session):
        assert alert_routing.resolve_alert_target(db_session, "nope-not-a-token") is None

    def test_disabled_cluster_raises_rather_than_returning_none(
        self, db_session, organization_id
    ):
        """
        "Wrong token" and "you turned this off" must be distinguishable, or
        debugging a missing page becomes guesswork.
        """
        cluster, raw = make_cluster(
            db_session, organization_id, status=ClusterStatus.DISABLED.value
        )

        with pytest.raises(alert_routing.ClusterDisabledError) as exc:
            alert_routing.resolve_alert_target(db_session, raw)
        assert exc.value.cluster.id == cluster.id

    def test_token_is_stored_only_as_a_hash(self, db_session, organization_id):
        cluster, raw = make_cluster(db_session, organization_id)

        assert cluster.token_hash == auth.hash_token(raw)
        assert cluster.token_hash != raw
        assert cluster.token_last4 == raw[-4:]
        for column in cluster.__table__.columns:
            value = getattr(cluster, column.name)
            if isinstance(value, str):
                assert raw not in value


class TestChainForIncident:
    def test_prefers_cluster_over_policy(self, db_session, organization_id):
        cluster, _ = make_cluster(db_session, organization_id, l1_phone="+15551112222")
        policy = models.EscalationPolicy(
            id=str(uuid.uuid4()), name="Old", l1_phone="+15559998888",
            cluster_id=cluster.id,
        )
        db_session.add(policy)
        db_session.flush()

        incident = models.Incident(
            id="INC-TEST01", policy_id=policy.id, cluster_id=cluster.id, title="t"
        )
        db_session.add(incident)
        db_session.flush()

        chain = alert_routing.chain_for_incident(db_session, incident)
        assert chain.source == "cluster"
        assert chain.phone_for_level(1) == "+15551112222"

    def test_falls_back_to_policy_when_cluster_has_no_chain(
        self, db_session, organization_id
    ):
        """A cluster with no L1 is not a usable chain — ring the policy instead."""
        cluster = Cluster(
            organization_id=organization_id,
            name=f"empty-{uuid.uuid4().hex[:8]}",
            display_name="Chainless",
        )
        db_session.add(cluster)
        db_session.flush()

        policy = models.EscalationPolicy(
            id=str(uuid.uuid4()), name="Old", l1_phone="+15559998888"
        )
        db_session.add(policy)
        db_session.flush()

        incident = models.Incident(
            id="INC-TEST02", policy_id=policy.id, cluster_id=cluster.id, title="t"
        )
        db_session.add(incident)
        db_session.flush()

        chain = alert_routing.chain_for_incident(db_session, incident)
        assert chain.source == "policy"
        assert chain.phone_for_level(1) == "+15559998888"

    def test_returns_none_when_nothing_resolves(self, db_session):
        incident = models.Incident(id="INC-TEST03", title="orphan")
        db_session.add(incident)
        db_session.flush()
        assert alert_routing.chain_for_incident(db_session, incident) is None

    def test_responder_label_never_empty(self, db_session, organization_id):
        cluster, _ = make_cluster(
            db_session, organization_id, l3_name=None, l3_phone="+15551110003"
        )
        chain = alert_routing.EscalationChain.from_cluster(cluster)
        assert chain.responder_label(1) == "On-call engineer"
        assert chain.responder_label(3) == "+15551110003"  # falls back to the number


class TestWebhookThroughCluster:
    """The full path: Grafana token → cluster → incident, with no policy involved."""

    def test_cluster_token_creates_attributed_incident(
        self, client, db_session, organization_id
    ):
        cluster, raw = make_cluster(db_session, organization_id)

        response = client.post(
            "/api/incidents",
            json={"title": "Cluster-routed alert", "description": "d", "severity": "critical"},
            headers={"Authorization": f"Bearer {raw}"},
        )

        assert response.status_code == 201
        assert response.json()["status"] == "triggered"

        incident = db_session.query(models.Incident).filter_by(id=response.json()["id"]).one()
        assert incident.cluster_id == cluster.id
        assert incident.policy_id is None

    def test_disabled_cluster_is_rejected_with_403(self, client, db_session, organization_id):
        _, raw = make_cluster(
            db_session, organization_id, status=ClusterStatus.DISABLED.value
        )

        response = client.post(
            "/api/incidents",
            json={"title": "t", "description": "d", "severity": "low"},
            headers={"Authorization": f"Bearer {raw}"},
        )

        assert response.status_code == 403
        assert "disabled" in response.json()["detail"].lower()

    def test_disabling_preserves_incident_history(self, client, db_session, organization_id):
        cluster, raw = make_cluster(db_session, organization_id)
        client.post(
            "/api/incidents",
            json={"title": "before disable", "description": "d", "severity": "low"},
            headers={"Authorization": f"Bearer {raw}"},
        )

        cluster.status = ClusterStatus.DISABLED.value
        db_session.flush()

        surviving = db_session.query(models.Incident).filter_by(cluster_id=cluster.id).count()
        assert surviving == 1

    def test_rotated_token_invalidates_the_old_one_immediately(
        self, client, db_session, organization_id
    ):
        cluster, old_token = make_cluster(db_session, organization_id)

        new_token = auth.generate_token()
        cluster.token_hash = auth.hash_token(new_token)
        cluster.token_last4 = new_token[-4:]
        db_session.flush()

        rejected = client.post(
            "/api/incidents",
            json={"title": "t", "description": "d", "severity": "low"},
            headers={"Authorization": f"Bearer {old_token}"},
        )
        accepted = client.post(
            "/api/incidents",
            json={"title": "t", "description": "d", "severity": "low"},
            headers={"Authorization": f"Bearer {new_token}"},
        )

        assert rejected.status_code == 403
        assert accepted.status_code == 201
