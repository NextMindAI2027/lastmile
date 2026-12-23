"""Add commission collection ledger and finance dashboard indexes.

Revision ID: 20261221_0014
Revises: 20261221_0013
Create Date: 2026-12-21
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa


revision = "20261221_0014"
down_revision = "20261221_0013"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_index(
        "ix_commission_accounts_status",
        "commission_accounts",
        ["status"],
        unique=False,
    )
    op.create_index(
        "ix_commission_settlements_kind_settled_at",
        "commission_settlements",
        ["charge_kind", "settled_at"],
        unique=False,
    )
    op.create_index(
        "ix_commission_settlements_user_settled_at",
        "commission_settlements",
        ["user_id", "settled_at"],
        unique=False,
    )
    op.create_index(
        "ix_commission_settlements_account_settled_at",
        "commission_settlements",
        ["account_id", "settled_at"],
        unique=False,
    )
    op.create_index(
        "ix_commission_settlements_status_settled_at",
        "commission_settlements",
        ["status", "settled_at"],
        unique=False,
    )
    op.create_index(
        "ix_commission_settlement_items_tariff_name",
        "commission_settlement_items",
        ["tariff_name"],
        unique=False,
    )
    op.create_index(
        "ix_commission_settlement_items_tariff_id",
        "commission_settlement_items",
        ["tariff_id"],
        unique=False,
    )

    op.create_table(
        "commission_collections",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("account_id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("amount", sa.Numeric(precision=14, scale=2), nullable=False),
        sa.Column("currency", sa.String(length=3), server_default="COP", nullable=False),
        sa.Column("method", sa.String(length=32), nullable=False),
        sa.Column("reference", sa.String(length=120), nullable=True),
        sa.Column("note", sa.String(length=500), nullable=True),
        sa.Column("collected_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_by", sa.String(length=36), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("amount > 0", name="ck_commission_collections_amount_positive"),
        sa.ForeignKeyConstraint(["account_id"], ["commission_accounts.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_commission_collections_account_collected_at",
        "commission_collections",
        ["account_id", "collected_at"],
        unique=False,
    )
    op.create_index(
        "ix_commission_collections_user_collected_at",
        "commission_collections",
        ["user_id", "collected_at"],
        unique=False,
    )
    op.create_index(
        "ix_commission_collections_collected_at",
        "commission_collections",
        ["collected_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_commission_collections_collected_at", table_name="commission_collections")
    op.drop_index("ix_commission_collections_user_collected_at", table_name="commission_collections")
    op.drop_index("ix_commission_collections_account_collected_at", table_name="commission_collections")
    op.drop_table("commission_collections")

    op.drop_index("ix_commission_settlement_items_tariff_id", table_name="commission_settlement_items")
    op.drop_index("ix_commission_settlement_items_tariff_name", table_name="commission_settlement_items")
    op.drop_index("ix_commission_settlements_status_settled_at", table_name="commission_settlements")
    op.drop_index("ix_commission_settlements_account_settled_at", table_name="commission_settlements")
    op.drop_index("ix_commission_settlements_user_settled_at", table_name="commission_settlements")
    op.drop_index("ix_commission_settlements_kind_settled_at", table_name="commission_settlements")
    op.drop_index("ix_commission_accounts_status", table_name="commission_accounts")
