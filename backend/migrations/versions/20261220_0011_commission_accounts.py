"""Create commission accounts and settlement ledgers for premium shipments.

Revision ID: 20261220_0011
Revises: 20261217_0010
Create Date: 2026-12-20
"""
from alembic import op
import sqlalchemy as sa


revision = "20261220_0011"
down_revision = "20261217_0010"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "commission_accounts",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("currency", sa.String(length=3), server_default="COP", nullable=False),
        sa.Column("balance", sa.Numeric(precision=14, scale=2), server_default="0", nullable=False),
        sa.Column("status", sa.String(length=16), server_default="active", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status IN ('active', 'suspended', 'closed')", name="ck_commission_accounts_status"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", name="uq_commission_accounts_user"),
    )
    op.create_index("ix_commission_accounts_user_id", "commission_accounts", ["user_id"], unique=False)

    op.create_table(
        "commission_settlements",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("account_id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("shipment_id", sa.Uuid(), nullable=False),
        sa.Column("payment_timing", sa.String(length=32), nullable=False),
        sa.Column("event", sa.String(length=16), nullable=False),
        sa.Column("freight_amount", sa.Numeric(precision=12, scale=2), server_default="0", nullable=False),
        sa.Column("freight_currency", sa.String(length=3), server_default="COP", nullable=False),
        sa.Column("total_amount", sa.Numeric(precision=14, scale=2), server_default="0", nullable=False),
        sa.Column("currency", sa.String(length=3), server_default="COP", nullable=False),
        sa.Column("status", sa.String(length=16), server_default="settled", nullable=False),
        sa.Column("settled_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["account_id"], ["commission_accounts.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["shipment_id"], ["shipments.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("shipment_id", "user_id", name="uq_commission_settlements_shipment_user"),
    )
    op.create_index("ix_commission_settlements_account_id", "commission_settlements", ["account_id"], unique=False)
    op.create_index("ix_commission_settlements_user_id", "commission_settlements", ["user_id"], unique=False)
    op.create_index("ix_commission_settlements_shipment_id", "commission_settlements", ["shipment_id"], unique=False)

    op.create_table(
        "commission_settlement_items",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("settlement_id", sa.Uuid(), nullable=False),
        sa.Column("tariff_id", sa.String(length=80), nullable=False),
        sa.Column("tariff_name", sa.String(length=180), nullable=False),
        sa.Column("tariff_type", sa.String(length=20), nullable=False),
        sa.Column("tariff_value", sa.Numeric(precision=14, scale=4), nullable=False),
        sa.Column("applied_amount", sa.Numeric(precision=14, scale=2), nullable=False),
        sa.Column("currency", sa.String(length=3), server_default="COP", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["settlement_id"], ["commission_settlements.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_commission_settlement_items_settlement_id",
        "commission_settlement_items",
        ["settlement_id"],
        unique=False,
    )

    op.execute(
        """
        INSERT INTO commission_accounts (id, user_id, currency, balance, status, created_at, updated_at)
        SELECT gen_random_uuid(), id, 'COP', 0, 'active', NOW(), NOW()
        FROM users
        ON CONFLICT (user_id) DO NOTHING
        """
    )


def downgrade() -> None:
    op.drop_index("ix_commission_settlement_items_settlement_id", table_name="commission_settlement_items")
    op.drop_table("commission_settlement_items")
    op.drop_index("ix_commission_settlements_shipment_id", table_name="commission_settlements")
    op.drop_index("ix_commission_settlements_user_id", table_name="commission_settlements")
    op.drop_index("ix_commission_settlements_account_id", table_name="commission_settlements")
    op.drop_table("commission_settlements")
    op.drop_index("ix_commission_accounts_user_id", table_name="commission_accounts")
    op.drop_table("commission_accounts")
