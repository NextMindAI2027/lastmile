"""Store the GPS location captured when a user registers.

Revision ID: 20261128_0036
Revises: 20261126_0035
Create Date: 2026-11-28
"""
import sqlalchemy as sa
from alembic import op


revision = "20261128_0036"
down_revision = "20261126_0035"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "userRegistrationLocation",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("latitude", sa.Numeric(10, 7), nullable=False),
        sa.Column("longitude", sa.Numeric(10, 7), nullable=False),
        sa.Column("accuracy_m", sa.Numeric(10, 2), nullable=True),
        sa.Column("captured_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", name="uq_userRegistrationLocation_user"),
    )


def downgrade() -> None:
    op.drop_table("userRegistrationLocation")
