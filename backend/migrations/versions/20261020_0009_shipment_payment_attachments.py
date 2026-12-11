"""Add shipment payment preferences and attachments.

Revision ID: 20261020_0009
Revises: 20261019_0008
Create Date: 2026-10-20
"""
from alembic import op
import sqlalchemy as sa

revision = "20261020_0009"
down_revision = "20261019_0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "shipment_contact",
        sa.Column("payment_timing", sa.String(length=32), server_default="", nullable=False),
    )
    op.add_column(
        "shipment_contact",
        sa.Column("payment_method", sa.String(length=32), server_default="", nullable=False),
    )
    op.add_column(
        "shipment_contact",
        sa.Column("payment_provider", sa.String(length=32), server_default="", nullable=False),
    )
    op.create_table(
        "shipment_attachments",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("shipment_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("kind", sa.String(length=20), nullable=False),
        sa.Column("original_name", sa.String(length=255), nullable=False),
        sa.Column("stored_name", sa.String(length=255), nullable=False),
        sa.Column("file_path", sa.Text(), nullable=False),
        sa.Column("content_type", sa.String(length=120), server_default="", nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["shipment_id"], ["shipments.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("stored_name"),
    )
    op.create_index(
        "ix_shipment_attachments_shipment_id",
        "shipment_attachments",
        ["shipment_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_shipment_attachments_shipment_id", table_name="shipment_attachments")
    op.drop_table("shipment_attachments")
    op.drop_column("shipment_contact", "payment_provider")
    op.drop_column("shipment_contact", "payment_method")
    op.drop_column("shipment_contact", "payment_timing")
