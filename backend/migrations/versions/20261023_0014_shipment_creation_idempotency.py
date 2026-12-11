"""Prevent duplicate shipment creation per sender and normalized payload.

Revision ID: 20261023_0014
Revises: 20261023_0013
Create Date: 2026-10-23
"""
from alembic import op
import sqlalchemy as sa


revision = "20261023_0014"
down_revision = "20261023_0013"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("shipments", sa.Column("creation_fingerprint", sa.String(length=64), nullable=True))
    op.create_index(
        "uq_shipments_sender_fingerprint",
        "shipments",
        ["remitente_id", "creation_fingerprint"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index("uq_shipments_sender_fingerprint", table_name="shipments")
    op.drop_column("shipments", "creation_fingerprint")
