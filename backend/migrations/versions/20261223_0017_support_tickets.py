"""Create support ticket tables.

Revision ID: 20261223_0017
Revises: 20261223_0016
Create Date: 2026-12-23
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa


revision = "20261223_0017"
down_revision = "20261223_0016"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "support_tickets",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("code", sa.String(length=32), nullable=False),
        sa.Column("requester_id", sa.Uuid(), nullable=False),
        sa.Column("requester_name", sa.String(length=160), nullable=False),
        sa.Column("requester_email", sa.String(length=254), nullable=False),
        sa.Column("requester_role", sa.String(length=40), nullable=False),
        sa.Column("scope", sa.String(length=16), server_default="process", nullable=False),
        sa.Column("process_node", sa.String(length=64), nullable=True),
        sa.Column("process_node_label", sa.String(length=180), server_default="", nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("incident_date", sa.Date(), nullable=False),
        sa.Column("involved_people", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="abierto", nullable=False),
        sa.Column("priority", sa.String(length=16), server_default="media", nullable=False),
        sa.Column("assigned_to_id", sa.Uuid(), nullable=True),
        sa.Column("assigned_to_name", sa.String(length=160), nullable=True),
        sa.Column("requester_notified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("admin_notified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("email_status", sa.String(length=16), server_default="pending", nullable=False),
        sa.Column("email_error", sa.Text(), server_default="", nullable=False),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("scope IN ('process', 'outside')", name="ck_support_tickets_scope"),
        sa.CheckConstraint(
            "status IN ('abierto', 'en_proceso', 'resuelto', 'cerrado')",
            name="ck_support_tickets_status",
        ),
        sa.CheckConstraint(
            "priority IN ('baja', 'media', 'alta', 'critica')",
            name="ck_support_tickets_priority",
        ),
        sa.ForeignKeyConstraint(["assigned_to_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["requester_id"], ["users.id"], ondelete="NO ACTION"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("code", name="uq_support_tickets_code"),
    )
    op.create_index("ix_support_tickets_code", "support_tickets", ["code"], unique=True)
    op.create_index("ix_support_tickets_requester_id", "support_tickets", ["requester_id"], unique=False)
    op.create_index("ix_support_tickets_status", "support_tickets", ["status"], unique=False)
    op.create_index("ix_support_tickets_priority", "support_tickets", ["priority"], unique=False)
    op.create_index(
        "ix_support_tickets_requester_created",
        "support_tickets",
        ["requester_id", "created_at"],
        unique=False,
    )
    op.create_index(
        "ix_support_tickets_status_created",
        "support_tickets",
        ["status", "created_at"],
        unique=False,
    )
    op.create_index(
        "ix_support_tickets_scope_created",
        "support_tickets",
        ["scope", "created_at"],
        unique=False,
    )

    op.create_table(
        "support_ticket_comments",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("ticket_id", sa.Uuid(), nullable=False),
        sa.Column("author_id", sa.Uuid(), nullable=False),
        sa.Column("author_name", sa.String(length=160), nullable=False),
        sa.Column("author_role", sa.String(length=40), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("is_internal", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["author_id"], ["users.id"], ondelete="NO ACTION"),
        sa.ForeignKeyConstraint(["ticket_id"], ["support_tickets.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_support_ticket_comments_ticket_id",
        "support_ticket_comments",
        ["ticket_id"],
        unique=False,
    )
    op.create_index(
        "ix_support_ticket_comments_ticket_created",
        "support_ticket_comments",
        ["ticket_id", "created_at"],
        unique=False,
    )

    op.create_table(
        "support_ticket_history",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("ticket_id", sa.Uuid(), nullable=False),
        sa.Column("actor_id", sa.Uuid(), nullable=True),
        sa.Column("actor_name", sa.String(length=160), nullable=False),
        sa.Column("event_type", sa.String(length=32), nullable=False),
        sa.Column("from_value", sa.String(length=160), server_default="", nullable=False),
        sa.Column("to_value", sa.String(length=160), server_default="", nullable=False),
        sa.Column("detail", sa.Text(), server_default="", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["actor_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["ticket_id"], ["support_tickets.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_support_ticket_history_ticket_id",
        "support_ticket_history",
        ["ticket_id"],
        unique=False,
    )
    op.create_index(
        "ix_support_ticket_history_ticket_created",
        "support_ticket_history",
        ["ticket_id", "created_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_support_ticket_history_ticket_created", table_name="support_ticket_history")
    op.drop_index("ix_support_ticket_history_ticket_id", table_name="support_ticket_history")
    op.drop_table("support_ticket_history")
    op.drop_index("ix_support_ticket_comments_ticket_created", table_name="support_ticket_comments")
    op.drop_index("ix_support_ticket_comments_ticket_id", table_name="support_ticket_comments")
    op.drop_table("support_ticket_comments")
    op.drop_index("ix_support_tickets_scope_created", table_name="support_tickets")
    op.drop_index("ix_support_tickets_status_created", table_name="support_tickets")
    op.drop_index("ix_support_tickets_requester_created", table_name="support_tickets")
    op.drop_index("ix_support_tickets_priority", table_name="support_tickets")
    op.drop_index("ix_support_tickets_status", table_name="support_tickets")
    op.drop_index("ix_support_tickets_requester_id", table_name="support_tickets")
    op.drop_index("ix_support_tickets_code", table_name="support_tickets")
    op.drop_table("support_tickets")
