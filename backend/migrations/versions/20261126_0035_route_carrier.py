"""Assign a carrier to shipping routes after bid acceptance.

Revision ID: 20261126_0035
Revises: 20261126_0034
Create Date: 2026-11-26
"""
import sqlalchemy as sa
from alembic import op


revision = "20261126_0035"
down_revision = "20261126_0034"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("shipping_routes", sa.Column("carrier_id", sa.Uuid(as_uuid=True), nullable=True))
    op.create_index("ix_shipping_routes_carrier_id", "shipping_routes", ["carrier_id"], unique=False)
    op.create_foreign_key(
        "fk_shipping_routes_carrier_id",
        "shipping_routes",
        "users",
        ["carrier_id"],
        ["id"],
        ondelete="RESTRICT",
    )


def downgrade() -> None:
    op.drop_constraint("fk_shipping_routes_carrier_id", "shipping_routes", type_="foreignkey")
    op.drop_index("ix_shipping_routes_carrier_id", table_name="shipping_routes")
    op.drop_column("shipping_routes", "carrier_id")
