"""Drop the redundant userRegistrationLocation user_id index.

Revision ID: 20261211_0004
Revises: 20261211_0003
Create Date: 2026-12-11

The unique constraint already creates a unique B-tree index on ``user_id``.
The additional non-unique index duplicates its lookup capability.
"""
from alembic import op
import sqlalchemy as sa


revision = "20261211_0004"
down_revision = "20261211_0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(sa.text('DROP INDEX IF EXISTS "ix_userRegistrationLocation_user_id"'))


def downgrade() -> None:
    op.execute(
        sa.text(
            'CREATE INDEX IF NOT EXISTS "ix_userRegistrationLocation_user_id" '
            'ON "userRegistrationLocation" (user_id)'
        )
    )
