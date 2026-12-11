"""Add shipment contact and declared value details.

Revision ID: 20261007_0003
Revises: 20261005_0002
Create Date: 2026-10-07
"""
from alembic import op
import sqlalchemy as sa

revision = "20261007_0003"
down_revision = "20261005_0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "shipment_contact",
        sa.Column("shipment_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("declared_value_amount", sa.Numeric(14, 2), nullable=True),
        sa.Column("declared_value_currency", sa.String(length=3), server_default="COP", nullable=False),
        sa.Column("origin_contact", sa.String(length=160), server_default="", nullable=False),
        sa.Column("origin_phone", sa.String(length=40), server_default="", nullable=False),
        sa.Column("destination_contact", sa.String(length=160), server_default="", nullable=False),
        sa.Column("destination_phone", sa.String(length=40), server_default="", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["shipment_id"], ["shipments.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("shipment_id"),
    )


def downgrade() -> None:
    op.drop_table("shipment_contact")