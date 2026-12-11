"""Persist carrier delivery validations with comment and timing data.

Revision ID: 20261125_0032
Revises: 20261125_0031
Create Date: 2026-11-25
"""
import sqlalchemy as sa
from alembic import op


revision = "20261125_0032"
down_revision = "20261125_0031"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "delivery_validations",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("shipment_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("carrier_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("picked_up_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("delivered_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("elapsed_seconds", sa.Integer(), nullable=True),
        sa.Column("estimated_seconds", sa.Integer(), nullable=True),
        sa.Column("difference_seconds", sa.Integer(), nullable=True),
        sa.Column("comment", sa.Text(), nullable=False, server_default=""),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["shipment_id"], ["shipments.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["carrier_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("shipment_id", name="uq_delivery_validations_shipment"),
    )
    op.create_index(
        "ix_delivery_validations_shipment_id",
        "delivery_validations",
        ["shipment_id"],
        unique=False,
    )
    op.create_index(
        "ix_delivery_validations_carrier_id",
        "delivery_validations",
        ["carrier_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_delivery_validations_carrier_id", table_name="delivery_validations")
    op.drop_index("ix_delivery_validations_shipment_id", table_name="delivery_validations")
    op.drop_table("delivery_validations")
