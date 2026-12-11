"""Add bids and per-recipient deliveries for shipping routes.

Revision ID: 20261126_0034
Revises: 20261126_0033
Create Date: 2026-11-26
"""
import sqlalchemy as sa
from alembic import op


revision = "20261126_0034"
down_revision = "20261126_0033"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "shipping_route_bids",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("route_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("carrier_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("total_amount", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("currency", sa.String(length=3), nullable=False, server_default="COP"),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="OFRECIDA"),
        sa.Column("note", sa.Text(), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["route_id"], ["shipping_routes.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["carrier_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("route_id", "carrier_id", name="uq_shipping_route_bids_route_carrier"),
    )
    op.create_index("ix_shipping_route_bids_route_id", "shipping_route_bids", ["route_id"], unique=False)
    op.create_index("ix_shipping_route_bids_carrier_id", "shipping_route_bids", ["carrier_id"], unique=False)

    op.create_table(
        "shipping_route_bid_deliveries",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("bid_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("recipient_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("amount", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.ForeignKeyConstraint(["bid_id"], ["shipping_route_bids.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["recipient_id"], ["shipping_route_recipients.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("bid_id", "recipient_id", name="uq_route_bid_delivery_recipient"),
    )
    op.create_index(
        "ix_shipping_route_bid_deliveries_bid_id",
        "shipping_route_bid_deliveries",
        ["bid_id"],
        unique=False,
    )
    op.create_index(
        "ix_shipping_route_bid_deliveries_recipient_id",
        "shipping_route_bid_deliveries",
        ["recipient_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_shipping_route_bid_deliveries_recipient_id", table_name="shipping_route_bid_deliveries")
    op.drop_index("ix_shipping_route_bid_deliveries_bid_id", table_name="shipping_route_bid_deliveries")
    op.drop_table("shipping_route_bid_deliveries")
    op.drop_index("ix_shipping_route_bids_carrier_id", table_name="shipping_route_bids")
    op.drop_index("ix_shipping_route_bids_route_id", table_name="shipping_route_bids")
    op.drop_table("shipping_route_bids")
