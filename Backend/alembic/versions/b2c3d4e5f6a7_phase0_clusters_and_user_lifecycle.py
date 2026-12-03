"""phase0: clusters, cluster membership, and the user-lifecycle tables

Adds the org structure (clusters, user_clusters) and the governance tables that
the auth work in phase 2 will use (access_requests, otp_codes, audit_logs), plus
the extra `users` columns for the role/status lifecycle.

Purely additive. Nothing reads these tables yet, so this migration is safe to
deploy on its own and verify before any behaviour changes.

Revision ID: b2c3d4e5f6a7
Revises: a1b2c3d4e5f6
Create Date: 2026-08-19
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = 'b2c3d4e5f6a7'
down_revision: Union[str, None] = 'a1b2c3d4e5f6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_ROLES = "'SUPERADMIN', 'PSE', 'TPM', 'PSM', 'DEV', 'SRE', 'DEVOPS', 'TOPS'"
_STATUSES = "'PENDING_VERIFICATION', 'PENDING_APPROVAL', 'ACTIVE', 'DISABLED'"


def upgrade() -> None:
    # --- clusters ------------------------------------------------------------
    op.create_table(
        'clusters',
        sa.Column('organization_id', sa.Uuid(), nullable=False),
        sa.Column('name', sa.String(length=80), nullable=False),
        sa.Column('display_name', sa.String(length=160), nullable=False),
        sa.Column('description', sa.String(length=500), nullable=True),
        sa.Column('status', sa.String(length=20), nullable=False, server_default='active'),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint("status IN ('active', 'disabled')", name=op.f('ck_clusters_status_valid')),
        sa.ForeignKeyConstraint(
            ['organization_id'],
            ['organizations.id'],
            name=op.f('fk_clusters_organization_id_organizations'),
            ondelete='CASCADE',
        ),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_clusters')),
    )
    op.create_index(op.f('ix_clusters_name'), 'clusters', ['name'], unique=True)
    op.create_index(op.f('ix_clusters_organization_id'), 'clusters', ['organization_id'])

    op.create_table(
        'user_clusters',
        sa.Column('user_id', sa.Uuid(), nullable=False),
        sa.Column('cluster_id', sa.Uuid(), nullable=False),
        sa.Column('is_primary', sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(
            ['cluster_id'], ['clusters.id'],
            name=op.f('fk_user_clusters_cluster_id_clusters'), ondelete='CASCADE',
        ),
        sa.ForeignKeyConstraint(
            ['user_id'], ['users.id'],
            name=op.f('fk_user_clusters_user_id_users'), ondelete='CASCADE',
        ),
        # The composite PK already enforces one membership row per
        # (user, cluster); a separate UNIQUE would duplicate that index.
        sa.PrimaryKeyConstraint('user_id', 'cluster_id', name=op.f('pk_user_clusters')),
    )

    # --- governance ----------------------------------------------------------
    op.create_table(
        'access_requests',
        sa.Column('user_id', sa.Uuid(), nullable=False),
        sa.Column('requested_role', sa.String(length=20), nullable=True),
        sa.Column('requested_cluster', sa.String(length=80), nullable=True),
        sa.Column('note', sa.Text(), nullable=True),
        sa.Column('status', sa.String(length=20), nullable=False, server_default='PENDING'),
        sa.Column('reviewed_by', sa.Uuid(), nullable=True),
        sa.Column('reviewed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('review_reason', sa.Text(), nullable=True),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint(
            "status IN ('PENDING', 'APPROVED', 'REJECTED')",
            name=op.f('ck_access_requests_status_valid'),
        ),
        sa.ForeignKeyConstraint(
            ['reviewed_by'], ['users.id'],
            name=op.f('fk_access_requests_reviewed_by_users'), ondelete='SET NULL',
        ),
        sa.ForeignKeyConstraint(
            ['user_id'], ['users.id'],
            name=op.f('fk_access_requests_user_id_users'), ondelete='CASCADE',
        ),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_access_requests')),
    )
    op.create_index('ix_access_requests_status_created', 'access_requests', ['status', 'created_at'])
    op.create_index(op.f('ix_access_requests_user_id'), 'access_requests', ['user_id'])

    op.create_table(
        'otp_codes',
        sa.Column('user_id', sa.Uuid(), nullable=False),
        # Hash only. A 6-digit code recovered from a database dump is a working
        # credential, so it gets the same treatment as the policy API tokens.
        sa.Column('code_hash', sa.String(length=255), nullable=False),
        sa.Column('purpose', sa.String(length=32), nullable=False),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('consumed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('attempt_count', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint(
            "purpose IN ('EMAIL_VERIFICATION', 'PASSWORD_RESET', 'LOGIN_2FA')",
            name=op.f('ck_otp_codes_purpose_valid'),
        ),
        sa.ForeignKeyConstraint(
            ['user_id'], ['users.id'],
            name=op.f('fk_otp_codes_user_id_users'), ondelete='CASCADE',
        ),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_otp_codes')),
    )
    op.create_index(op.f('ix_otp_codes_user_id'), 'otp_codes', ['user_id'])
    op.create_index('ix_otp_codes_user_purpose', 'otp_codes', ['user_id', 'purpose'])

    op.create_table(
        'audit_logs',
        sa.Column('actor_user_id', sa.Uuid(), nullable=True),
        sa.Column('action', sa.String(length=64), nullable=False),
        sa.Column('target_type', sa.String(length=64), nullable=True),
        sa.Column('target_id', sa.String(length=64), nullable=True),
        sa.Column('metadata', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column('ip_address', sa.String(length=45), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.ForeignKeyConstraint(
            ['actor_user_id'], ['users.id'],
            name=op.f('fk_audit_logs_actor_user_id_users'), ondelete='SET NULL',
        ),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_audit_logs')),
    )
    op.create_index('ix_audit_logs_action_created', 'audit_logs', ['action', 'created_at'])
    op.create_index(op.f('ix_audit_logs_actor_user_id'), 'audit_logs', ['actor_user_id'])
    op.create_index('ix_audit_logs_target', 'audit_logs', ['target_type', 'target_id'])

    # --- users: role/status lifecycle ---------------------------------------
    # The table is empty at this point (the platform auth stack is not wired in
    # yet), so widening `status` and adding a CHECK carries no backfill risk.
    op.add_column('users', sa.Column('phone', sa.String(length=32), nullable=True))
    op.add_column('users', sa.Column('role', sa.String(length=20), nullable=True))
    op.add_column('users', sa.Column('email_verified_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('users', sa.Column('created_by', sa.Uuid(), nullable=True))
    op.add_column(
        'users',
        sa.Column('must_change_password', sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.alter_column(
        'users', 'status',
        existing_type=sa.VARCHAR(length=20),
        type_=sa.String(length=24),
        existing_nullable=False,
        server_default='PENDING_VERIFICATION',
    )
    op.create_index(op.f('ix_users_role'), 'users', ['role'])
    op.create_foreign_key(
        op.f('fk_users_created_by_users'), 'users', 'users',
        ['created_by'], ['id'], ondelete='SET NULL',
    )
    op.create_check_constraint('role_valid', 'users', f"role IS NULL OR role IN ({_ROLES})")
    op.create_check_constraint('status_valid', 'users', f"status IN ({_STATUSES})")

    # Deferred from the phase1 migration, which could not create it because
    # `users` did not exist yet at that point in the graph.
    op.create_foreign_key(
        op.f('fk_organizations_owner_id_users'), 'organizations', 'users',
        ['owner_id'], ['id'], ondelete='SET NULL',
    )


def downgrade() -> None:
    op.drop_constraint(op.f('fk_organizations_owner_id_users'), 'organizations', type_='foreignkey')

    op.drop_constraint(op.f('ck_users_status_valid'), 'users', type_='check')
    op.drop_constraint(op.f('ck_users_role_valid'), 'users', type_='check')
    op.drop_constraint(op.f('fk_users_created_by_users'), 'users', type_='foreignkey')
    op.drop_index(op.f('ix_users_role'), table_name='users')
    op.alter_column(
        'users', 'status',
        existing_type=sa.String(length=24),
        type_=sa.VARCHAR(length=20),
        existing_nullable=False,
        server_default='active',
    )
    op.drop_column('users', 'must_change_password')
    op.drop_column('users', 'created_by')
    op.drop_column('users', 'email_verified_at')
    op.drop_column('users', 'role')
    op.drop_column('users', 'phone')

    op.drop_index('ix_audit_logs_target', table_name='audit_logs')
    op.drop_index(op.f('ix_audit_logs_actor_user_id'), table_name='audit_logs')
    op.drop_index('ix_audit_logs_action_created', table_name='audit_logs')
    op.drop_table('audit_logs')

    op.drop_index('ix_otp_codes_user_purpose', table_name='otp_codes')
    op.drop_index(op.f('ix_otp_codes_user_id'), table_name='otp_codes')
    op.drop_table('otp_codes')

    op.drop_index(op.f('ix_access_requests_user_id'), table_name='access_requests')
    op.drop_index('ix_access_requests_status_created', table_name='access_requests')
    op.drop_table('access_requests')

    op.drop_table('user_clusters')

    op.drop_index(op.f('ix_clusters_organization_id'), table_name='clusters')
    op.drop_index(op.f('ix_clusters_name'), table_name='clusters')
    op.drop_table('clusters')
