"""Add reverse logistics service type and autonomous pickup handover table.

Revision ID: 20261225_0050
Revises: 20261225_0049
Create Date: 2026-12-25
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261225_0050"
down_revision = "20261225_0049"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "shipments",
        sa.Column(
            "service_type",
            sa.String(length=32),
            nullable=False,
            server_default="ESTANDAR",
        ),
    )
    op.create_index("ix_shipments_service_type", "shipments", ["service_type"])
    op.create_check_constraint(
        "ck_shipments_service_type",
        "shipments",
        "service_type IN ('ESTANDAR', 'LOGISTICA_INVERSA')",
    )
    op.create_table(
        "shipment_pickup_handovers",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("shipment_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("party_type", sa.String(length=20), nullable=False, server_default="tercero"),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("document", sa.String(length=40), nullable=False),
        sa.Column("phone", sa.String(length=40), nullable=False, server_default=""),
        sa.Column("relationship", sa.String(length=80), nullable=False, server_default=""),
        sa.Column("observation", sa.Text(), nullable=False, server_default=""),
        sa.Column("recorded_by_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("recorded_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "party_type IN ('tercero')",
            name="ck_shipment_pickup_handovers_party_type",
        ),
        sa.ForeignKeyConstraint(["shipment_id"], ["shipments.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["recorded_by_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("shipment_id", name="uq_shipment_pickup_handovers_shipment"),
    )
    op.create_index(
        "ix_shipment_pickup_handovers_shipment_id",
        "shipment_pickup_handovers",
        ["shipment_id"],
    )
    op.create_index(
        "ix_shipment_pickup_handovers_recorded_by_id",
        "shipment_pickup_handovers",
        ["recorded_by_id"],
    )


def downgrade() -> None:
    op.drop_table("shipment_pickup_handovers")
    op.drop_constraint("ck_shipments_service_type", "shipments", type_="check")
    op.drop_index("ix_shipments_service_type", table_name="shipments")
    op.drop_column("shipments", "service_type")
