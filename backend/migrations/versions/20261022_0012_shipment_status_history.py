"""Persist shipment status transitions for the timeline.

Revision ID: 20261022_0012
Revises: 20261022_0011
Create Date: 2026-10-22
"""
from alembic import op
import sqlalchemy as sa
from uuid import uuid4


revision = "20261022_0012"
down_revision = "20261022_0011"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "shipment_status_history",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("shipment_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("from_status", sa.String(length=32), nullable=True),
        sa.Column("to_status", sa.String(length=32), nullable=False),
        sa.Column("actor_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["shipment_id"], ["shipments.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["actor_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_shipment_status_history_shipment_id", "shipment_status_history", ["shipment_id"])
    op.create_index("ix_shipment_status_history_occurred_at", "shipment_status_history", ["occurred_at"])
    connection = op.get_bind()
    shipments = connection.execute(
        sa.text("SELECT id, estado, remitente_id, created_at FROM shipments")
    ).mappings()
    for shipment in shipments:
        connection.execute(
            sa.text(
                """INSERT INTO shipment_status_history
                (id, shipment_id, from_status, to_status, actor_id, occurred_at)
                VALUES (:id, :shipment_id, :from_status, :to_status, :actor_id, :occurred_at)"""
            ),
            {
                "id": str(uuid4()),
                "shipment_id": shipment["id"],
                "from_status": None,
                "to_status": shipment["estado"],
                "actor_id": shipment["remitente_id"],
                "occurred_at": shipment["created_at"],
            },
        )


def downgrade() -> None:
    op.drop_index("ix_shipment_status_history_occurred_at", table_name="shipment_status_history")
    op.drop_index("ix_shipment_status_history_shipment_id", table_name="shipment_status_history")
    op.drop_table("shipment_status_history")
