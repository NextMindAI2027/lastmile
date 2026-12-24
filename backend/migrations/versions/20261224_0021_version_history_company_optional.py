"""Register version 1.3.1 in version_history.

Revision ID: 20261224_0021
Revises: 20261224_0020
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0021"
down_revision = "20261224_0020"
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
                "version": "2026.12.24_1.3.1",
                "semantic_version": "1.3.1",
                "build_date": "2026.12.24",
                "change_type": "PATCH",
                "title": "Empresa opcional en registro personal para todos los roles",
                "changes": [
                    "Se hizo opcional el campo Empresa para el uso personal en "
                    "remitente, transportista y receptor.",
                    "Se mantuvo obligatorio el campo Empresa para el uso empresarial "
                    "en todos los roles.",
                    "Se guarda vacío el campo Empresa cuando no se informa en uso personal.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.24_1.3.1'")
