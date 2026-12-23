"""Persist admin menu visibility settings.

Revision ID: 20261223_0016
Revises: 20261222_0015
Create Date: 2026-12-23
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa


revision = "20261223_0016"
down_revision = "20261222_0015"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "system_settings",
        sa.Column(
            "menu_config",
            sa.JSON(),
            nullable=False,
            server_default=sa.text("'{}'"),
        ),
    )


def downgrade() -> None:
    op.drop_column("system_settings", "menu_config")
