"""Create user referral relations.

Revision ID: 20261125_0029
Revises: 20261124_0028
Create Date: 2026-11-25
"""
import sqlalchemy as sa
from alembic import op


revision = "20261125_0029"
down_revision = "20261124_0028"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "user_referrals",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("referrer_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("referred_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["referrer_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["referred_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("referred_id", name="uq_user_referrals_referred_id"),
    )
    op.create_index(
        "ix_user_referrals_referrer_id", "user_referrals", ["referrer_id"], unique=False
    )
    op.create_index(
        "ix_user_referrals_referred_id", "user_referrals", ["referred_id"], unique=False
    )


def downgrade() -> None:
    op.drop_index("ix_user_referrals_referred_id", table_name="user_referrals")
    op.drop_index("ix_user_referrals_referrer_id", table_name="user_referrals")
    op.drop_table("user_referrals")
