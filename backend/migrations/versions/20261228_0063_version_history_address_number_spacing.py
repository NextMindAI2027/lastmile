"""Register version 1.28.2 in version_history.

Revision ID: 20261228_0063
Revises: 20261228_0062
Create Date: 2026-12-28
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261228_0063"
down_revision = "20261228_0062"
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
                "version": "2026.12.28_1.28.2",
                "semantic_version": "1.28.2",
                "build_date": "2026.12.28",
                "change_type": "PATCH",
                "title": "Espaciado del número de placa concatenado",
                "changes": [
                    "El componente AddressNumber concatena el número de placa "
                    "con espacios alrededor de «#» y «-»: «# vía - placa», "
                    "por ejemplo «# 15 - 20 AP 502».",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.28_1.28.2'")
