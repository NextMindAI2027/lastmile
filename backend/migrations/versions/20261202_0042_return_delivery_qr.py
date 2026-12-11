"""Persist the carrier return-delivery QR and sender reception.

Revision ID: 20261202_0042
Revises: 20261202_0041
Create Date: 2026-12-02

The carrier generates a QR with the shipment id, location and timestamp to
hand the package back to the sender. The sender scans it and the shipment
moves to ``DEVOLUCION_RECIBIDA``.
"""
from alembic import op
import sqlalchemy as sa


revision = "20261202_0042"
down_revision = "20261202_0041"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "shipment_returns",
        sa.Column("delivery_qr_generated_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "shipment_returns",
        sa.Column("delivery_qr_latitude", sa.Numeric(10, 7), nullable=True),
    )
    op.add_column(
        "shipment_returns",
        sa.Column("delivery_qr_longitude", sa.Numeric(10, 7), nullable=True),
    )
    op.add_column(
        "shipment_returns",
        sa.Column("delivery_qr_accuracy_m", sa.Numeric(8, 2), nullable=True),
    )
    op.add_column(
        "shipment_returns",
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "shipment_returns",
        sa.Column("received_by", sa.Uuid(as_uuid=True), nullable=True),
    )
    op.create_foreign_key(
        "fk_shipment_returns_received_by_users",
        "shipment_returns",
        "users",
        ["received_by"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index(
        "ix_shipment_returns_received_by",
        "shipment_returns",
        ["received_by"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_shipment_returns_received_by", table_name="shipment_returns")
    op.drop_constraint(
        "fk_shipment_returns_received_by_users",
        "shipment_returns",
        type_="foreignkey",
    )
    op.drop_column("shipment_returns", "received_by")
    op.drop_column("shipment_returns", "received_at")
    op.drop_column("shipment_returns", "delivery_qr_accuracy_m")
    op.drop_column("shipment_returns", "delivery_qr_longitude")
    op.drop_column("shipment_returns", "delivery_qr_latitude")
    op.drop_column("shipment_returns", "delivery_qr_generated_at")
