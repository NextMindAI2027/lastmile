"""Register version 1.24.0 in version_history.

Revision ID: 20261228_0054
Revises: 20261228_0053
Create Date: 2026-12-28
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261228_0054"
down_revision = "20261228_0053"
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
                "version": "2026.12.28_1.24.0",
                "semantic_version": "1.24.0",
                "build_date": "2026.12.28",
                "change_type": "MINOR",
                "title": "Sincronización del Historial de versiones del Panel Admin",
                "changes": [
                    "Se completó el Historial de versiones del Panel Admin con las "
                    "versiones 1.13.1 a 1.23.0 que faltaban por registrar.",
                    "La skill version-control ahora exige registrar cada nueva versión "
                    "en la tabla version_history mediante una migración Alembic para "
                    "mantener actualizada la lista del Panel Admin.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.28_1.24.0'")
