"""Register version 1.28.4 in version_history.

Revision ID: 20261228_0065
Revises: 20261228_0064
Create Date: 2026-12-28
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261228_0065"
down_revision = "20261228_0064"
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
                "version": "2026.12.28_1.28.4",
                "semantic_version": "1.28.4",
                "build_date": "2026.12.28",
                "change_type": "PATCH",
                "title": "Validación del backend alineada con la captura de dirección",
                "changes": [
                    "La validación del backend acepta el formato capturado por "
                    "AddressNumber: espacios alrededor de «#» y «-», tramos "
                    "alfanuméricos de hasta 6 caracteres y complemento opcional "
                    "AP, IN, TO, BL, MZ, LT, LC, OF, PI o nombre completo.",
                    "Se agregan pruebas de direcciones con complemento y se "
                    "mantiene el rechazo de textos inválidos.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.28_1.28.4'")
