"""Add voice note metadata to shipment chat messages.

Revision ID: 20261222_0015
Revises: 20261221_0014
Create Date: 2026-12-22
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa


revision = "20261222_0015"
down_revision = "20261221_0014"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "shipment_chat_messages",
        sa.Column("kind", sa.String(length=16), server_default="text", nullable=False),
    )
    op.add_column(
        "shipment_chat_messages",
        sa.Column("audio_path", sa.String(length=500), nullable=True),
    )
    op.add_column(
        "shipment_chat_messages",
        sa.Column("audio_mime_type", sa.String(length=120), nullable=True),
    )
    op.add_column(
        "shipment_chat_messages",
        sa.Column("audio_size_bytes", sa.Integer(), nullable=True),
    )
    op.add_column(
        "shipment_chat_messages",
        sa.Column("audio_duration_ms", sa.Integer(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("shipment_chat_messages", "audio_duration_ms")
    op.drop_column("shipment_chat_messages", "audio_size_bytes")
    op.drop_column("shipment_chat_messages", "audio_mime_type")
    op.drop_column("shipment_chat_messages", "audio_path")
    op.drop_column("shipment_chat_messages", "kind")
