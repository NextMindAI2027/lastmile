"""Create system_alarms table for shipment process alarms.

Revision ID: 20261224_0040
Revises: 20261224_0039
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0040"
down_revision = "20261224_0039"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "system_alarms",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("priority", sa.String(length=16), nullable=False),
        sa.Column("alarm_type", sa.String(length=64), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("shipment_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("details", sa.JSON(), nullable=False, server_default=sa.text("'{}'")),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.CheckConstraint(
            "priority IN ('Urgente', 'Alta', 'Media', 'Baja')",
            name="ck_system_alarms_priority",
        ),
        sa.ForeignKeyConstraint(["shipment_id"], ["shipments.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_system_alarms_created_at", "system_alarms", ["created_at"])
    op.create_index("ix_system_alarms_shipment_id", "system_alarms", ["shipment_id"])


def downgrade() -> None:
    op.drop_table("system_alarms")
