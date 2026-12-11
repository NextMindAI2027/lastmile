"""Add incident support plans and driver notifications.

Revision ID: 20261121_0027
Revises: 20261121_0026
"""

from alembic import op
import sqlalchemy as sa


revision = "20261121_0027"
down_revision = "20261121_0026"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "incident_support_plans",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("incident_id", sa.Uuid(), nullable=False),
        sa.Column("shipment_id", sa.Uuid(), nullable=False),
        sa.Column("created_by", sa.Uuid(), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="OPEN"),
        sa.Column("severity", sa.String(length=16), nullable=False),
        sa.Column("package_intact", sa.Boolean(), nullable=False),
        sa.Column("pickup_address", sa.Text(), nullable=False),
        sa.Column("pickup_latitude", sa.Numeric(10, 7), nullable=True),
        sa.Column("pickup_longitude", sa.Numeric(10, 7), nullable=True),
        sa.Column("destination_address", sa.Text(), nullable=False),
        sa.Column("recipient_name", sa.String(length=160), nullable=False),
        sa.Column("recipient_phone", sa.String(length=40), nullable=False, server_default=""),
        sa.Column("notes", sa.Text(), nullable=False, server_default=""),
        sa.Column("idempotency_key", sa.String(length=180), nullable=True),
        sa.Column("notified_drivers", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["incident_id"], ["shipment_incidents.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["shipment_id"], ["shipments.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="NO ACTION"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("incident_id"),
        sa.UniqueConstraint("idempotency_key"),
    )
    op.create_index("ix_incident_support_plans_incident_id", "incident_support_plans", ["incident_id"], unique=False)
    op.create_index("ix_incident_support_plans_shipment_id", "incident_support_plans", ["shipment_id"], unique=False)
    op.create_table(
        "driver_incident_notifications",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("support_plan_id", sa.Uuid(), nullable=False),
        sa.Column("driver_id", sa.Uuid(), nullable=False),
        sa.Column("shipment_id", sa.Uuid(), nullable=False),
        sa.Column("title", sa.String(length=180), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("read", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["support_plan_id"], ["incident_support_plans.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["driver_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["shipment_id"], ["shipments.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_driver_incident_notifications_plan", "driver_incident_notifications", ["support_plan_id"], unique=False)
    op.create_index("ix_driver_incident_notifications_driver", "driver_incident_notifications", ["driver_id"], unique=False)
    op.create_index("ix_driver_incident_notifications_shipment", "driver_incident_notifications", ["shipment_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_driver_incident_notifications_shipment", table_name="driver_incident_notifications")
    op.drop_index("ix_driver_incident_notifications_driver", table_name="driver_incident_notifications")
    op.drop_index("ix_driver_incident_notifications_plan", table_name="driver_incident_notifications")
    op.drop_table("driver_incident_notifications")
    op.drop_index("ix_incident_support_plans_shipment_id", table_name="incident_support_plans")
    op.drop_index("ix_incident_support_plans_incident_id", table_name="incident_support_plans")
    op.drop_table("incident_support_plans")
