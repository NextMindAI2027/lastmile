"""Create support settings for the administrative support email.

Revision ID: 20261223_0018
Revises: 20261223_0017
Create Date: 2026-12-23
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa


revision = "20261223_0018"
down_revision = "20261223_0017"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "support_settings",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("support_email", sa.String(length=254), server_default="", nullable=False),
        sa.Column("updated_by", sa.String(length=36), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )


def downgrade() -> None:
    op.drop_table("support_settings")
