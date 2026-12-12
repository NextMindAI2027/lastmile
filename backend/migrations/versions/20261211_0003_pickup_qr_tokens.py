"""Add server-issued one-time tokens for pickup QR codes.

Revision ID: 20261211_0003
Revises: 20261211_0002
Create Date: 2026-12-11
"""
from alembic import op
import sqlalchemy as sa


revision = "20261211_0003"
down_revision = "20261211_0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "shipments",
        sa.Column("pickup_qr_token_hash", sa.String(length=64), nullable=True),
    )
    op.add_column(
        "shipments",
        sa.Column("pickup_qr_expires_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "shipments",
        sa.Column("pickup_qr_used_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index(
        "ix_shipments_pickup_qr_token_hash",
        "shipments",
        ["pickup_qr_token_hash"],
        unique=False,
    )
    op.add_column(
        "shipping_route_recipients",
        sa.Column("pickup_qr_token_hash", sa.String(length=64), nullable=True),
    )
    op.add_column(
        "shipping_route_recipients",
        sa.Column("pickup_qr_expires_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "shipping_route_recipients",
        sa.Column("pickup_qr_used_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index(
        "ix_shipping_route_recipients_pickup_qr_token_hash",
        "shipping_route_recipients",
        ["pickup_qr_token_hash"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        "ix_shipping_route_recipients_pickup_qr_token_hash",
        table_name="shipping_route_recipients",
    )
    op.drop_column("shipping_route_recipients", "pickup_qr_used_at")
    op.drop_column("shipping_route_recipients", "pickup_qr_expires_at")
    op.drop_column("shipping_route_recipients", "pickup_qr_token_hash")
    op.drop_index("ix_shipments_pickup_qr_token_hash", table_name="shipments")
    op.drop_column("shipments", "pickup_qr_used_at")
    op.drop_column("shipments", "pickup_qr_expires_at")
    op.drop_column("shipments", "pickup_qr_token_hash")
