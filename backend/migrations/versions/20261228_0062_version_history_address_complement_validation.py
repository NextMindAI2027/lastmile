"""Register version 1.28.1 in version_history.

Revision ID: 20261228_0062
Revises: 20261228_0061
Create Date: 2026-12-28
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261228_0062"
down_revision = "20261228_0061"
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
                "version": "2026.12.28_1.28.1",
                "semantic_version": "1.28.1",
                "build_date": "2026.12.28",
                "change_type": "PATCH",
                "title": "Validación de direcciones con complemento de Número Placa",
                "changes": [
                    "La validación de direcciones ahora acepta el complemento "
                    "capturado en Número Placa (AP, IN, TO, BL, MZ, LT, LC, OF, "
                    "PI y nombres completos) al final de la dirección urbana.",
                    "Los tramos del número de dirección admiten valores "
                    "alfanuméricos de hasta 6 caracteres, como 15BIS o 20BIS.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.28_1.28.1'")
