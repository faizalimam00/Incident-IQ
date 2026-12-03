"""phase2: server defaults for the users NOT NULL counters

`failed_login_count` and `email_verified` were NOT NULL with Python-side
defaults only. Any insert that does not go through the ORM — a data migration,
an admin CLI, a psql session — violates the constraint instead of getting the
sensible zero/false. A NOT NULL column whose default lives only in application
code is a trap for the next person holding a SQL prompt.

Revision ID: e5f6a7b8c9d0
Revises: d4e5f6a7b8c9
Create Date: 2026-08-20
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'e5f6a7b8c9d0'
down_revision: Union[str, None] = 'd4e5f6a7b8c9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column('users', 'failed_login_count', server_default='0')
    op.alter_column('users', 'email_verified', server_default=sa.false())


def downgrade() -> None:
    op.alter_column('users', 'email_verified', server_default=None)
    op.alter_column('users', 'failed_login_count', server_default=None)
