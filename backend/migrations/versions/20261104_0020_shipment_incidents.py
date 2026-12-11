"""Add shipment incidents with photo, location, chat and email tracking.

Revision ID: 20261104_0020
Revises: 20261103_0019
Create Date: 2026-11-04
"""
import sqlalchemy as sa
from alembic import op


revision = "20261104_0020"
down_revision = "20261103_0019"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "shipment_incidents",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("code", sa.String(length=24), nullable=False),
        sa.Column("shipment_id", sa.Uuid(), nullable=False),
        sa.Column("reporter_id", sa.Uuid(), nullable=False),
        sa.Column("types", sa.JSON(), nullable=False),
        sa.Column("categories", sa.JSON(), nullable=False),
        sa.Column("severity", sa.String(length=16), nullable=False),
        sa.Column("severity_label", sa.String(length=60), nullable=False),
        sa.Column("incident_code_value", sa.String(length=16), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("actions", sa.Text(), nullable=False),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("latitude", sa.Numeric(precision=10, scale=7), nullable=True),
        sa.Column("longitude", sa.Numeric(precision=10, scale=7), nullable=True),
        sa.Column("accuracy_m", sa.Numeric(precision=8, scale=2), nullable=True),
        sa.Column("location_address", sa.Text(), nullable=True),
        sa.Column("photo_attachment_id", sa.Uuid(), nullable=True),
        sa.Column("chat_message_id", sa.Uuid(), nullable=True),
        sa.Column("email_status", sa.String(length=16), nullable=False, server_default="not_sent"),
        sa.Column("email_sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("email_error", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["shipment_id"], ["shipments.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["reporter_id"], ["users.id"], ondelete="NO ACTION"),
        sa.ForeignKeyConstraint(
            ["photo_attachment_id"], ["shipment_attachments.id"], ondelete="SET NULL"
        ),
        sa.ForeignKeyConstraint(
            ["chat_message_id"], ["shipment_chat_messages.id"], ondelete="SET NULL"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_shipment_incidents_code"), "shipment_incidents", ["code"], unique=True
    )
    op.create_index(
        op.f("ix_shipment_incidents_shipment_id"),
        "shipment_incidents",
        ["shipment_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_shipment_incidents_shipment_id"), table_name="shipment_incidents")
    op.drop_index(op.f("ix_shipment_incidents_code"), table_name="shipment_incidents")
    op.drop_table("shipment_incidents")
