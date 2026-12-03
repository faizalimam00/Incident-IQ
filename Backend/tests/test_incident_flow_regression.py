"""
Regression test for the live alerting path.

This is the test that has to keep passing through every phase of the cluster
rollout. It replays what production actually does — Grafana POSTs to
`/api/incidents` with a bearer token, the backend resolves a policy, opens an
incident, and Twilio calls back — and asserts that none of the shapes that
Grafana and Twilio depend on have moved.

Twilio itself is stubbed. The assertion is about *our* contract, not theirs: a
real call would make the test slow, flaky and expensive without testing
anything we control.
"""
from __future__ import annotations

import uuid

import pytest
from sqlalchemy import text

from app import models
from app.services import auth


@pytest.fixture()
def cluster_id(db_session):
    org_id = uuid.uuid4()
    cid = uuid.uuid4()
    db_session.execute(
        text(
            "INSERT INTO organizations (id, name, slug, timezone, is_active) "
            "VALUES (:id, 'Test Org', :slug, 'UTC', true)"
        ),
        {"id": org_id, "slug": f"test-{org_id.hex[:8]}"},
    )
    db_session.execute(
        text(
            "INSERT INTO clusters (id, organization_id, name, display_name, status) "
            "VALUES (:id, :org, :name, 'Test Cluster', 'active')"
        ),
        {"id": cid, "org": org_id, "name": f"test-{cid.hex[:8]}"},
    )
    db_session.flush()
    return cid


@pytest.fixture()
def policy_and_token(db_session, cluster_id):
    """A policy with a known API token, exactly as the console would create it."""
    raw_token = auth.generate_token()
    policy = models.EscalationPolicy(
        id=str(uuid.uuid4()),
        name="Production Critical",
        cluster_id=cluster_id,
        l1_phone="+15551110001",
        l1_name="On-call engineer",
        l2_phone="+15551110002",
        l2_name="Platform lead",
        l3_phone="+15551110003",
        l3_name="Head of engineering",
        ring_timeout_sec=20,
        dtmf_timeout_sec=8,
        escalation_delay_sec=60,
        api_token_hash=auth.hash_token(raw_token),
        token_last4=raw_token[-4:],
    )
    db_session.add(policy)
    db_session.flush()
    return policy, raw_token


GRAFANA_PAYLOAD = {
    "title": "Checkout API — elevated 5xx rate",
    "description": "Threshold breached for 3 windows.",
    "severity": "critical",
    "source": "grafana",
    "metadata": {"service": "checkout-api", "region": "ap-south-1"},
}


class TestWebhookContract:
    """The shapes Grafana depends on. Changing any of these breaks alerting."""

    def test_creates_incident_and_returns_expected_body(self, client, policy_and_token):
        policy, raw_token = policy_and_token

        response = client.post(
            "/api/incidents",
            json=GRAFANA_PAYLOAD,
            headers={"Authorization": f"Bearer {raw_token}"},
        )

        assert response.status_code == 201
        body = response.json()
        # Grafana's contact point treats a non-2xx as a delivery failure and
        # retries; the body shape is what downstream tooling reads.
        assert set(body) == {"id", "status"}
        assert body["status"] == "triggered"
        assert body["id"].startswith("INC-")

    def test_missing_token_is_401(self, client):
        response = client.post("/api/incidents", json=GRAFANA_PAYLOAD)
        assert response.status_code == 401

    def test_malformed_authorization_header_is_401(self, client):
        response = client.post(
            "/api/incidents", json=GRAFANA_PAYLOAD, headers={"Authorization": "Token abc"}
        )
        assert response.status_code == 401

    def test_unknown_token_is_403(self, client):
        response = client.post(
            "/api/incidents",
            json=GRAFANA_PAYLOAD,
            headers={"Authorization": "Bearer definitely-not-a-real-token"},
        )
        assert response.status_code == 403

    def test_token_is_never_stored_in_plaintext(self, db_session, policy_and_token):
        policy, raw_token = policy_and_token
        stored = db_session.query(models.EscalationPolicy).filter_by(id=policy.id).one()

        assert stored.api_token_hash == auth.hash_token(raw_token)
        assert stored.api_token_hash != raw_token
        assert stored.token_last4 == raw_token[-4:]
        # Nothing on the row may contain the token itself.
        for column in stored.__table__.columns:
            value = getattr(stored, column.name)
            if isinstance(value, str):
                assert raw_token not in value


class TestClusterAttribution:
    """Phase 0/1 behaviour: incidents inherit their policy's cluster."""

    def test_incident_inherits_cluster_from_policy(self, client, db_session, policy_and_token):
        policy, raw_token = policy_and_token

        response = client.post(
            "/api/incidents",
            json=GRAFANA_PAYLOAD,
            headers={"Authorization": f"Bearer {raw_token}"},
        )
        incident_id = response.json()["id"]

        incident = db_session.query(models.Incident).filter_by(id=incident_id).one()
        assert incident.cluster_id == policy.cluster_id
        assert incident.policy_id == policy.id

    def test_policy_without_cluster_still_pages(self, client, db_session):
        """
        A policy the backfill has not reached must still raise an incident.

        `cluster_id` is nullable until phase 4 precisely so that a backfill gap
        degrades to an unattributed incident rather than a dropped page.
        """
        raw_token = auth.generate_token()
        db_session.add(
            models.EscalationPolicy(
                id=str(uuid.uuid4()),
                name="Unmigrated policy",
                cluster_id=None,
                l1_phone="+15551110009",
                api_token_hash=auth.hash_token(raw_token),
                token_last4=raw_token[-4:],
            )
        )
        db_session.flush()

        response = client.post(
            "/api/incidents",
            json=GRAFANA_PAYLOAD,
            headers={"Authorization": f"Bearer {raw_token}"},
        )

        assert response.status_code == 201
        incident = db_session.query(models.Incident).filter_by(id=response.json()["id"]).one()
        assert incident.cluster_id is None


class TestTwilioContract:
    """The shapes Twilio depends on. These URLs are configured in the console."""

    def test_voice_returns_twiml_with_ack_and_escalate_prompts(
        self, client, db_session, policy_and_token
    ):
        policy, raw_token = policy_and_token
        incident_id = client.post(
            "/api/incidents",
            json=GRAFANA_PAYLOAD,
            headers={"Authorization": f"Bearer {raw_token}"},
        ).json()["id"]

        response = client.post(f"/twilio/voice?incident_id={incident_id}&level=1")

        assert response.status_code == 200
        assert "xml" in response.headers["content-type"]
        body = response.text
        assert "<Response>" in body
        assert "<Gather" in body
        # The keypad contract responders are trained on.
        assert "Press 8 to acknowledge" in body
        assert "Press 6 to escalate" in body
        assert policy.l2_name in body

    def test_keypad_8_acknowledges_and_stops_escalation(
        self, client, db_session, policy_and_token
    ):
        policy, raw_token = policy_and_token
        incident_id = client.post(
            "/api/incidents",
            json=GRAFANA_PAYLOAD,
            headers={"Authorization": f"Bearer {raw_token}"},
        ).json()["id"]

        response = client.post(
            f"/twilio/dtmf?incident_id={incident_id}&level=1", data={"Digits": "8"}
        )

        assert response.status_code == 200
        db_session.expire_all()
        incident = db_session.query(models.Incident).filter_by(id=incident_id).one()
        assert incident.status == models.IncidentStatus.ACKNOWLEDGED
        assert incident.ack_level == 1
        assert incident.acknowledged_by == policy.l1_name

    def test_voice_on_resolved_incident_hangs_up(self, client, db_session, policy_and_token):
        policy, raw_token = policy_and_token
        incident_id = client.post(
            "/api/incidents",
            json=GRAFANA_PAYLOAD,
            headers={"Authorization": f"Bearer {raw_token}"},
        ).json()["id"]

        incident = db_session.query(models.Incident).filter_by(id=incident_id).one()
        incident.status = models.IncidentStatus.RESOLVED
        db_session.flush()

        response = client.post(f"/twilio/voice?incident_id={incident_id}&level=1")
        assert response.status_code == 200
        assert "Hangup" in response.text


class TestHealthCheck:
    def test_healthz_reports_database_reachable(self, client):
        response = client.get("/healthz")
        assert response.status_code == 200
        assert response.json() == {"status": "ok", "database": "ok"}
