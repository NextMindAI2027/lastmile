"""Backfill default freight payment values.

Revision ID: 20261021_0010
Revises: 20261020_0009
Create Date: 2026-10-21
"""
from alembic import op
import sqlalchemy as sa

revision = "20261021_0010"
down_revision = "20261020_0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        sa.text(
            "UPDATE shipment_contact "
            "SET payment_timing = 'contra_entrega' "
            "WHERE payment_timing IS NULL OR payment_timing = ''"
        )
    )
    op.execute(
        sa.text(
            "UPDATE shipment_contact "
            "SET payment_method = 'efectivo' "
            "WHERE payment_method IS NULL OR payment_method = ''"
        )
    )
    op.alter_column(
        "shipment_contact",
        "payment_timing",
        server_default="contra_entrega",
    )
    op.alter_column(
        "shipment_contact",
        "payment_method",
        server_default="efectivo",
    )


def downgrade() -> None:
    op.alter_column("shipment_contact", "payment_timing", server_default="")
    op.alter_column("shipment_contact", "payment_method", server_default="")
