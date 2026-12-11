"""Add per-trip amounts to shipping route bids.

Revision ID: 20261130_0038
Revises: 20261130_0037
Create Date: 2026-11-30
"""
import sqlalchemy as sa
from alembic import op


revision = "20261130_0038"
down_revision = "20261130_0037"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "shipping_route_bid_trips",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("bid_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("package_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("amount", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.ForeignKeyConstraint(["bid_id"], ["shipping_route_bids.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["package_id"], ["shipping_route_packages.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("bid_id", "package_id", name="uq_route_bid_trip_package"),
    )
    op.create_index(
        "ix_shipping_route_bid_trips_bid_id",
        "shipping_route_bid_trips",
        ["bid_id"],
        unique=False,
    )
    op.create_index(
        "ix_shipping_route_bid_trips_package_id",
        "shipping_route_bid_trips",
        ["package_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_shipping_route_bid_trips_package_id", table_name="shipping_route_bid_trips")
    op.drop_index("ix_shipping_route_bid_trips_bid_id", table_name="shipping_route_bid_trips")
    op.drop_table("shipping_route_bid_trips")
