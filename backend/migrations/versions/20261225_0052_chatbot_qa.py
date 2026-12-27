"""Create chatbot Q&A entries table.

Revision ID: 20261225_0052
Revises: 20261225_0051
Create Date: 2026-12-27
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261225_0052"
down_revision = "20261225_0051"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "chatbot_qa_entries",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("context_key", sa.String(length=160), nullable=False),
        sa.Column("context_label", sa.String(length=255), server_default="", nullable=False),
        sa.Column("question", sa.String(length=500), nullable=False),
        sa.Column("answer", sa.Text(), nullable=False),
        sa.Column("question_normalized", sa.String(length=500), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "context_key",
            "question_normalized",
            name="uq_chatbot_qa_entries_context_question",
        ),
    )
    op.create_index(
        "ix_chatbot_qa_entries_context_updated",
        "chatbot_qa_entries",
        ["context_key", "updated_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_chatbot_qa_entries_context_updated", table_name="chatbot_qa_entries")
    op.drop_table("chatbot_qa_entries")
