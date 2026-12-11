"""Add the registration photo to user records.

Revision ID: 20261117_0024
Revises: 20261114_0023
Create Date: 2026-11-17
"""
import sqlalchemy as sa
from alembic import op


revision = "20261117_0024"
down_revision = "20261114_0023"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("photo_path", sa.String(length=500), nullable=False, server_default=""),
    )


def downgrade() -> None:
    op.drop_column("users", "photo_path")
