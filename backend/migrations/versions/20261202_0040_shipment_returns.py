"""Persist package returns rejected by the recipient.

Revision ID: 20261202_0040
Revises: 20261202_0039
Create Date: 2026-12-02

Each rejected shipment stores the return comment, the verification checks the
recipient left unchecked and the exact rejection timestamp. The status
transition lives in ``shipment_status_history`` so the sender notification is
derived from the same source of truth.
"""
from alembic import op
import sqlalchemy as sa


revision = "20261202_0040"
down_revision = "20261202_0039"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "shipment_returns",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("shipment_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("recipient_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("comment", sa.Text(), nullable=False, server_default=""),
        sa.Column("unchecked_checks", sa.Text(), nullable=False, server_default="[]"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["shipment_id"], ["shipments.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["recipient_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("shipment_id", name="uq_shipment_returns_shipment"),
    )
    op.create_index(
        "ix_shipment_returns_shipment_id",
        "shipment_returns",
        ["shipment_id"],
        unique=False,
    )
    op.create_index(
        "ix_shipment_returns_recipient_id",
        "shipment_returns",
        ["recipient_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_shipment_returns_recipient_id", table_name="shipment_returns")
    op.drop_index("ix_shipment_returns_shipment_id", table_name="shipment_returns")
    op.drop_table("shipment_returns")
