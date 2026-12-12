"""Add server-issued tokens for return QR codes.

Revision ID: 20261211_0005
Revises: 20261211_0004
Create Date: 2026-12-11
"""
from alembic import op
import sqlalchemy as sa


revision = "20261211_0005"
down_revision = "20261211_0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    for prefix in ("return", "return_delivery"):
        op.add_column(
            "shipment_returns",
            sa.Column(f"{prefix}_qr_token_hash", sa.String(length=64), nullable=True),
        )
        op.add_column(
            "shipment_returns",
            sa.Column(f"{prefix}_qr_expires_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.add_column(
            "shipment_returns",
            sa.Column(f"{prefix}_qr_used_at", sa.DateTime(timezone=True), nullable=True),
        )
        op.create_index(
            f"ix_shipment_returns_{prefix}_qr_token_hash",
            "shipment_returns",
            [f"{prefix}_qr_token_hash"],
            unique=False,
        )


def downgrade() -> None:
    for prefix in ("return", "return_delivery"):
        op.drop_index(
            f"ix_shipment_returns_{prefix}_qr_token_hash",
            table_name="shipment_returns",
        )
        op.drop_column("shipment_returns", f"{prefix}_qr_used_at")
        op.drop_column("shipment_returns", f"{prefix}_qr_expires_at")
        op.drop_column("shipment_returns", f"{prefix}_qr_token_hash")
