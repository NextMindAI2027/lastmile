"""Register version 1.28.3 in version_history.

Revision ID: 20261228_0064
Revises: 20261228_0063
Create Date: 2026-12-28
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261228_0064"
down_revision = "20261228_0063"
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
                "version": "2026.12.28_1.28.3",
                "semantic_version": "1.28.3",
                "build_date": "2026.12.28",
                "change_type": "PATCH",
                "title": "Floating labels y vista previa en AddressNumber",
                "changes": [
                    "Los campos «Número de vía», «Número de placa» y «Número o "
                    "valor del complemento» usan floating labels.",
                    "Debajo del texto de formato se muestra la concatenación "
                    "actual con la misma tipografía de los campos numéricos.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.28_1.28.3'")
