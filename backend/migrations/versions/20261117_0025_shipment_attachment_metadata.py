"""Add document metadata to shipment attachments.

Revision ID: 20261117_0025
Revises: 20261117_0024
Create Date: 2026-11-17
"""
import sqlalchemy as sa
from alembic import op


revision = "20261117_0025"
down_revision = "20261117_0024"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "shipment_attachments",
        sa.Column("document_number", sa.String(length=100), nullable=False, server_default=""),
    )
    op.add_column(
        "shipment_attachments",
        sa.Column("physical_document", sa.Boolean(), nullable=False, server_default=sa.false()),
    )


def downgrade() -> None:
    op.drop_column("shipment_attachments", "physical_document")
    op.drop_column("shipment_attachments", "document_number")
