"""Add soft deletion timestamp for expired shipments.

Revision ID: 20261112_0021
Revises: 20261104_0020
Create Date: 2026-11-12
"""
import sqlalchemy as sa
from alembic import op


revision = "20261112_0021"
down_revision = "20261104_0020"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "shipments",
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index(op.f("ix_shipments_deleted_at"), "shipments", ["deleted_at"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_shipments_deleted_at"), table_name="shipments")
    op.drop_column("shipments", "deleted_at")
