"""Register version 1.28.5 in version_history.

Revision ID: 20261228_0066
Revises: 20261228_0065
Create Date: 2026-12-28
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261228_0066"
down_revision = "20261228_0065"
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
                "version": "2026.12.28_1.28.5",
                "semantic_version": "1.28.5",
                "build_date": "2026.12.28",
                "change_type": "PATCH",
                "title": "Palabras de acción en las tarjetas de rol del registro",
                "changes": [
                    "Las tarjetas de rol del registro muestran «Enviar» sobre "
                    "Remitente, «Transportar» sobre Transportista y «Recibir» "
                    "sobre Receptor.",
                    "Las palabras de acción ajustan su tamaño de fuente para "
                    "igualar el ancho del rol que queda debajo.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.28_1.28.5'")
