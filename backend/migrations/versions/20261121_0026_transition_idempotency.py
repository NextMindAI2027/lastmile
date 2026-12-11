"""Persist idempotency keys for shipment status transitions.

Revision ID: 20261121_0026
Revises: 20261117_0025
Create Date: 2026-11-21
"""

from alembic import op
import sqlalchemy as sa


revision = "20261121_0026"
down_revision = "20261117_0025"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "shipment_status_history",
        sa.Column("operation", sa.String(length=64), nullable=True),
    )
    op.add_column(
        "shipment_status_history",
        sa.Column("idempotency_key", sa.String(length=180), nullable=True),
    )
    op.create_unique_constraint(
        "uq_shipment_status_history_idempotency_key",
        "shipment_status_history",
        ["idempotency_key"],
    )


def downgrade() -> None:
    op.drop_constraint(
        "uq_shipment_status_history_idempotency_key",
        "shipment_status_history",
        type_="unique",
    )
    op.drop_column("shipment_status_history", "idempotency_key")
    op.drop_column("shipment_status_history", "operation")
