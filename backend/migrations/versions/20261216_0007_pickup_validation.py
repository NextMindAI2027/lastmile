"""Add timestamp for sender-side pickup validation.

Revision ID: 20261216_0007
Revises: 20261215_0006
Create Date: 2026-12-16
"""
from alembic import op
import sqlalchemy as sa


revision = "20261216_0007"
down_revision = "20261215_0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "shipments",
        sa.Column("pickup_validated_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("shipments", "pickup_validated_at")
