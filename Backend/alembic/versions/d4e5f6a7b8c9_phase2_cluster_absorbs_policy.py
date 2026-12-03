"""phase2: the cluster absorbs the escalation policy

Adds the escalation chain, webhook token and timing columns onto `clusters`, so
one cluster is one L1→L2→L3 chain behind one Grafana token.

Every column is nullable (or has a server default), and `escalation_policies` is
left completely untouched. That combination is what makes this deployable on its
own: after this migration the old table is still the only thing serving traffic,
and the new columns are simply empty. The backfill
(`scripts/backfill_policies_to_clusters.py`) fills them; token resolution then
prefers clusters and falls back to policies, so there is never a moment where a
Grafana token stops resolving.

`escalation_policies` is retained, deprecated but intact, for one release cycle
as the rollback target. A later migration drops it.

Revision ID: d4e5f6a7b8c9
Revises: c3d4e5f6a7b8
Create Date: 2026-08-20
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'd4e5f6a7b8c9'
down_revision: Union[str, None] = 'c3d4e5f6a7b8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # --- escalation chain ----------------------------------------------------
    op.add_column('clusters', sa.Column('l1_name', sa.String(length=160), nullable=True))
    op.add_column('clusters', sa.Column('l1_phone', sa.String(length=32), nullable=True))
    op.add_column('clusters', sa.Column('l2_name', sa.String(length=160), nullable=True))
    op.add_column('clusters', sa.Column('l2_phone', sa.String(length=32), nullable=True))
    op.add_column('clusters', sa.Column('l3_name', sa.String(length=160), nullable=True))
    op.add_column('clusters', sa.Column('l3_phone', sa.String(length=32), nullable=True))
    op.add_column('clusters', sa.Column('twilio_from_number', sa.String(length=32), nullable=True))

    # --- webhook credential --------------------------------------------------
    # Hash + last4 only, exactly as escalation_policies stored it. The index is
    # on the hot path: every inbound alert resolves a cluster by token hash.
    op.add_column('clusters', sa.Column('token_hash', sa.String(length=255), nullable=True))
    op.add_column('clusters', sa.Column('token_last4', sa.String(length=8), nullable=True))
    op.add_column(
        'clusters', sa.Column('token_rotated_at', sa.DateTime(timezone=True), nullable=True)
    )
    op.create_index(op.f('ix_clusters_token_hash'), 'clusters', ['token_hash'])

    # --- timing --------------------------------------------------------------
    # Server defaults mirror the values escalation_policies used, so a cluster
    # created without explicit timings behaves like the old default policy.
    op.add_column(
        'clusters',
        sa.Column('ringing_timeout_sec', sa.Integer(), nullable=False, server_default='20'),
    )
    op.add_column(
        'clusters',
        sa.Column('keypad_timeout_sec', sa.Integer(), nullable=False, server_default='8'),
    )
    op.add_column(
        'clusters',
        sa.Column('escalation_delay_sec', sa.Integer(), nullable=False, server_default='60'),
    )

    op.add_column('clusters', sa.Column('created_by', sa.Uuid(), nullable=True))
    op.create_foreign_key(
        op.f('fk_clusters_created_by_users'), 'clusters', 'users',
        ['created_by'], ['id'], ondelete='SET NULL',
    )


def downgrade() -> None:
    op.drop_constraint(op.f('fk_clusters_created_by_users'), 'clusters', type_='foreignkey')
    op.drop_column('clusters', 'created_by')
    op.drop_column('clusters', 'escalation_delay_sec')
    op.drop_column('clusters', 'keypad_timeout_sec')
    op.drop_column('clusters', 'ringing_timeout_sec')
    op.drop_index(op.f('ix_clusters_token_hash'), table_name='clusters')
    op.drop_column('clusters', 'token_rotated_at')
    op.drop_column('clusters', 'token_last4')
    op.drop_column('clusters', 'token_hash')
    op.drop_column('clusters', 'twilio_from_number')
    op.drop_column('clusters', 'l3_phone')
    op.drop_column('clusters', 'l3_name')
    op.drop_column('clusters', 'l2_phone')
    op.drop_column('clusters', 'l2_name')
    op.drop_column('clusters', 'l1_phone')
    op.drop_column('clusters', 'l1_name')
