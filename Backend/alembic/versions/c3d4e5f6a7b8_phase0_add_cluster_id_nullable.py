"""phase0: add nullable cluster_id to escalation_policies and incidents

Deliberately its own migration, and deliberately nullable.

Nullable first means this can ship while every existing row still has NULL:
the webhook keeps creating incidents, the console keeps listing them, and
nothing depends on the column yet. The backfill (phase 1) populates it, the
log-only RBAC window (phase 3) proves nothing was missed, and only then does
phase 4 tighten it to NOT NULL.

Revision ID: c3d4e5f6a7b8
Revises: b2c3d4e5f6a7
Create Date: 2026-08-19
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'c3d4e5f6a7b8'
down_revision: Union[str, None] = 'b2c3d4e5f6a7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('escalation_policies', sa.Column('cluster_id', sa.Uuid(), nullable=True))
    op.create_index(
        op.f('ix_escalation_policies_cluster_id'), 'escalation_policies', ['cluster_id']
    )
    op.create_foreign_key(
        op.f('fk_escalation_policies_cluster_id_clusters'),
        'escalation_policies', 'clusters', ['cluster_id'], ['id'],
    )

    # Denormalised from the policy at creation time rather than joined, so that
    # cluster-scoped incident listing stays a single-table indexed read.
    op.add_column('incidents', sa.Column('cluster_id', sa.Uuid(), nullable=True))
    op.create_index(op.f('ix_incidents_cluster_id'), 'incidents', ['cluster_id'])
    op.create_foreign_key(
        op.f('fk_incidents_cluster_id_clusters'),
        'incidents', 'clusters', ['cluster_id'], ['id'],
    )


def downgrade() -> None:
    op.drop_constraint(op.f('fk_incidents_cluster_id_clusters'), 'incidents', type_='foreignkey')
    op.drop_index(op.f('ix_incidents_cluster_id'), table_name='incidents')
    op.drop_column('incidents', 'cluster_id')

    op.drop_constraint(
        op.f('fk_escalation_policies_cluster_id_clusters'),
        'escalation_policies', type_='foreignkey',
    )
    op.drop_index(op.f('ix_escalation_policies_cluster_id'), table_name='escalation_policies')
    op.drop_column('escalation_policies', 'cluster_id')
