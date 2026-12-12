"""Persist rate-management settings configured by administrators.

Revision ID: 20261211_0001
Revises: 20261202_0042
Create Date: 2026-12-11

The rate-management screen was previously stored only in browser local
storage. This singleton table keeps its full configuration in the backend so
all administrators share the same tariffs, assignments and projections.
"""
from alembic import op
import sqlalchemy as sa


revision = "20261211_0001"
down_revision = "20261202_0042"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "rate_management_settings",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("state", sa.JSON(), nullable=False),
        sa.Column("schema_version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("updated_by", sa.String(length=36), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_rate_management_settings_updated_by",
        "rate_management_settings",
        ["updated_by"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        "ix_rate_management_settings_updated_by",
        table_name="rate_management_settings",
    )
    op.drop_table("rate_management_settings")
