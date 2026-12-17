"""Block carriers from bidding after an overdue in-transit delivery incident.

Revision ID: 20261217_0010
Revises: 20261216_0009
Create Date: 2026-12-17
"""
from alembic import op
import sqlalchemy as sa


revision = "20261217_0010"
down_revision = "20261216_0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("bids_blocked", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    op.add_column(
        "users",
        sa.Column("bids_blocked_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column("bids_blocked_reason", sa.String(length=255), server_default="", nullable=False),
    )


def downgrade() -> None:
    op.drop_column("users", "bids_blocked_reason")
    op.drop_column("users", "bids_blocked_at")
    op.drop_column("users", "bids_blocked")
