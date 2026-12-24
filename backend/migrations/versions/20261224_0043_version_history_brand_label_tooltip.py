"""Register version 1.12.2 in version_history.

Revision ID: 20261224_0043
Revises: 20261224_0042
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0043"
down_revision = "20261224_0042"
branch_labels = None
depends_on = None


def upgrade() -> None:
    history_table = sa.table(
        "version_history",
        sa.column("version", sa.String),
        sa.column("semantic_version", sa.String),
        sa.column("build_date", sa.String),
        sa.column("change_type", sa.String),
        sa.column("title", sa.String),
        sa.column("changes", sa.JSON),
    )
    op.bulk_insert(
        history_table,
        [
            {
                "version": "2026.12.24_1.12.2",
                "semantic_version": "1.12.2",
                "build_date": "2026.12.24",
                "change_type": "PATCH",
                "title": "Tooltip de versión y eslogan en el label Envío Fácil",
                "changes": [
                    "Se agregó un tooltip al label Envío Fácil con el eslogan "
                    "Círculo de Confianza y la versión actual de la aplicación.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.24_1.12.2'")
