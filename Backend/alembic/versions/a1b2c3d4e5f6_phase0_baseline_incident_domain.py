"""phase0: baseline the incident domain in PostgreSQL

Brings the tables that previously lived in SQLite (`pagerduty.db`) under Alembic
control, with the schema they had at cutover. No new columns are introduced
here — `cluster_id` arrives separately in the phase0c migration so each change
is reviewable and revertible on its own.

`users` from the SQLite schema is created as `legacy_users`: the platform stack
already owns `users` in this database. See `app/models.py::User`.

Revision ID: a1b2c3d4e5f6
Revises: c6f283c579b9
Create Date: 2026-08-19
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, None] = 'c6f283c579b9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# SQLAlchemy's Enum persists the member NAME, not its value — the SQLite rows
# hold 'SUPERADMIN', 'RESPONDER', 'RESOLVED' and so on. These definitions must
# match those names exactly or the data copy will fail its constraint.
ENUM_TYPES: dict[str, tuple[str, ...]] = {
    'userrole': ('SUPERADMIN', 'USER'),
    'contactrole': ('ADMIN', 'RESPONDER', 'OBSERVER'),
    'contactstatus': ('ACTIVE', 'INACTIVE'),
    'incidentstatus': ('NEW', 'CALLING', 'ACKNOWLEDGED', 'FAILED', 'RESOLVED'),
}


def _ref(name: str) -> postgresql.ENUM:
    """
    Reference an enum type without emitting DDL for it.

    `create_type=False` matters: the types are created once, explicitly, at the
    top of `upgrade()`. Without this flag `op.create_table` would try to CREATE
    TYPE a second time and abort the migration on a duplicate-object error.
    """
    return postgresql.ENUM(*ENUM_TYPES[name], name=name, create_type=False)


def upgrade() -> None:
    bind = op.get_bind()
    for name, values in ENUM_TYPES.items():
        postgresql.ENUM(*values, name=name).create(bind, checkfirst=True)

    _user_role = _ref('userrole')
    _contact_role = _ref('contactrole')
    _contact_status = _ref('contactstatus')
    _incident_status = _ref('incidentstatus')

    op.create_table(
        'legacy_users',
        sa.Column('id', sa.String(), nullable=False),
        sa.Column('email', sa.String(), nullable=False),
        sa.Column('password_hash', sa.String(), nullable=False),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('role', _user_role, nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('updated_at', sa.DateTime(), nullable=True),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_legacy_users')),
    )
    op.create_index(op.f('ix_legacy_users_email'), 'legacy_users', ['email'], unique=True)

    op.create_table(
        'contacts',
        sa.Column('id', sa.String(), nullable=False),
        sa.Column('full_name', sa.String(), nullable=False),
        sa.Column('email', sa.String(), nullable=False),
        sa.Column('phone', sa.String(), nullable=False),
        sa.Column('designation', sa.String(), nullable=True),
        sa.Column('role', _contact_role, nullable=True),
        sa.Column('status', _contact_status, nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('updated_at', sa.DateTime(), nullable=True),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_contacts')),
    )
    op.create_index(op.f('ix_contacts_email'), 'contacts', ['email'], unique=True)

    op.create_table(
        'escalation_policies',
        sa.Column('id', sa.String(), nullable=False),
        sa.Column('name', sa.String(), nullable=True),
        sa.Column('description', sa.String(), nullable=True),
        sa.Column('l1_phone', sa.String(), nullable=True),
        sa.Column('l1_name', sa.String(), nullable=True),
        sa.Column('l2_phone', sa.String(), nullable=True),
        sa.Column('l2_name', sa.String(), nullable=True),
        sa.Column('l3_phone', sa.String(), nullable=True),
        sa.Column('l3_name', sa.String(), nullable=True),
        sa.Column('twilio_from_number', sa.String(), nullable=True),
        sa.Column('ring_timeout_sec', sa.Integer(), nullable=True),
        sa.Column('dtmf_timeout_sec', sa.Integer(), nullable=True),
        sa.Column('escalation_delay_sec', sa.Integer(), nullable=True),
        # Token storage is unchanged: SHA-256 hash plus the last four characters
        # for display. Plaintext is never persisted.
        sa.Column('api_token_hash', sa.String(), nullable=True),
        sa.Column('token_last4', sa.String(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('updated_at', sa.DateTime(), nullable=True),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_escalation_policies')),
    )
    op.create_index(op.f('ix_escalation_policies_name'), 'escalation_policies', ['name'])
    # The webhook resolves a policy by token hash on every single alert, so this
    # index is on the hot path.
    op.create_index(
        op.f('ix_escalation_policies_api_token_hash'), 'escalation_policies', ['api_token_hash']
    )

    op.create_table(
        'incidents',
        sa.Column('id', sa.String(), nullable=False),
        sa.Column('policy_id', sa.String(), nullable=True),
        sa.Column('title', sa.String(), nullable=True),
        sa.Column('description', sa.String(), nullable=True),
        sa.Column('severity', sa.String(), nullable=True),
        sa.Column('status', _incident_status, nullable=True),
        sa.Column('current_level', sa.Integer(), nullable=True),
        sa.Column('acknowledged_by', sa.String(), nullable=True),
        sa.Column('ack_level', sa.Integer(), nullable=True),
        sa.Column('ack_method', sa.String(), nullable=True),
        sa.Column('payload_json', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('updated_at', sa.DateTime(), nullable=True),
        sa.Column('is_silenced', sa.Boolean(), nullable=True),
        sa.Column('silenced_at', sa.DateTime(), nullable=True),
        sa.Column('silenced_until', sa.DateTime(), nullable=True),
        sa.Column('silenced_by', sa.String(), nullable=True),
        sa.Column('silence_reason', sa.String(), nullable=True),
        sa.Column('unsilenced_at', sa.DateTime(), nullable=True),
        sa.Column('unsilenced_by', sa.String(), nullable=True),
        sa.ForeignKeyConstraint(
            ['policy_id'],
            ['escalation_policies.id'],
            name=op.f('fk_incidents_policy_id_escalation_policies'),
        ),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_incidents')),
    )

    op.create_table(
        'call_logs',
        sa.Column('id', sa.String(), nullable=False),
        sa.Column('incident_id', sa.String(), nullable=True),
        sa.Column('level', sa.Integer(), nullable=True),
        sa.Column('to_number', sa.String(), nullable=True),
        sa.Column('call_sid', sa.String(), nullable=True),
        sa.Column('status', sa.String(), nullable=True),
        sa.Column('digits', sa.String(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(
            ['incident_id'], ['incidents.id'], name=op.f('fk_call_logs_incident_id_incidents')
        ),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_call_logs')),
    )


def downgrade() -> None:
    op.drop_table('call_logs')
    op.drop_table('incidents')
    op.drop_index(
        op.f('ix_escalation_policies_api_token_hash'), table_name='escalation_policies'
    )
    op.drop_index(op.f('ix_escalation_policies_name'), table_name='escalation_policies')
    op.drop_table('escalation_policies')
    op.drop_index(op.f('ix_contacts_email'), table_name='contacts')
    op.drop_table('contacts')
    op.drop_index(op.f('ix_legacy_users_email'), table_name='legacy_users')
    op.drop_table('legacy_users')

    bind = op.get_bind()
    for name, values in ENUM_TYPES.items():
        postgresql.ENUM(*values, name=name).drop(bind, checkfirst=True)
