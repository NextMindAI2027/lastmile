"""Add carrier vehicles registered during carrier account creation.

Revision ID: 20261114_0023
Revises: 20261113_0022
Create Date: 2026-11-14
"""
import sqlalchemy as sa
from alembic import op


revision = "20261114_0023"
down_revision = "20261113_0022"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "carrier_vehicles",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("carrier_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("vehicle_type", sa.String(length=20), nullable=False),
        sa.Column("plate", sa.String(length=10), nullable=False),
        sa.Column("capacity_kg", sa.Numeric(precision=10, scale=2), nullable=False),
        sa.Column("model", sa.String(length=80), nullable=False),
        sa.Column("driver_name", sa.String(length=180), nullable=True),
        sa.Column("driver_document", sa.String(length=40), nullable=True),
        sa.Column("driver_phone", sa.String(length=40), nullable=True),
        sa.Column("driver_license", sa.String(length=40), nullable=True),
        sa.Column("helper_name", sa.String(length=180), nullable=True),
        sa.Column("helper_document", sa.String(length=40), nullable=True),
        sa.Column("helper_phone", sa.String(length=40), nullable=True),
        sa.Column("helper_license", sa.String(length=40), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "vehicle_type IN ('camioneta', 'camion', 'tractomula', 'furgon', "
            "'moto', 'van', 'otro')",
            name="ck_carrier_vehicles_type",
        ),
        sa.CheckConstraint("capacity_kg > 0", name="ck_carrier_vehicles_capacity"),
        sa.CheckConstraint(
            "(driver_name IS NULL AND driver_document IS NULL AND driver_phone IS NULL "
            "AND driver_license IS NULL) OR (driver_name IS NOT NULL "
            "AND driver_document IS NOT NULL AND driver_phone IS NOT NULL "
            "AND driver_license IS NOT NULL)",
            name="ck_carrier_vehicles_driver",
        ),
        sa.CheckConstraint(
            "(helper_name IS NULL AND helper_document IS NULL AND helper_phone IS NULL) "
            "OR (helper_name IS NOT NULL AND helper_document IS NOT NULL "
            "AND helper_phone IS NOT NULL)",
            name="ck_carrier_vehicles_helper",
        ),
        sa.ForeignKeyConstraint(["carrier_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("plate", name="uq_carrier_vehicles_plate"),
    )
    op.create_index(
        "ix_carrier_vehicles_carrier_id",
        "carrier_vehicles",
        ["carrier_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_carrier_vehicles_carrier_id", table_name="carrier_vehicles")
    op.drop_table("carrier_vehicles")
