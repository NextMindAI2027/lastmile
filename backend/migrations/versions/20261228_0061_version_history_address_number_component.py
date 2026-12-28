"""Register version 1.28.0 in version_history.

Revision ID: 20261228_0061
Revises: 20261228_0060
Create Date: 2026-12-28
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261228_0061"
down_revision = "20261228_0060"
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
                "version": "2026.12.28_1.28.0",
                "semantic_version": "1.28.0",
                "build_date": "2026.12.28",
                "change_type": "MINOR",
                "title": "Componente reutilizable AddressNumber para número de placa",
                "changes": [
                    "Se crea el componente reutilizable AddressNumber con campos "
                    "# vía - placa de hasta 6 caracteres alfanuméricos y "
                    "complemento opcional (AP, IN, TO, BL, MZ, LT, LC, OF, PI).",
                    "En la Validación de Dirección se agrega el botón «Número "
                    "Placa» junto a «Tipos de vía»; al aceptar el formulario se "
                    "inserta la cadena resultante en el campo Dirección.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.28_1.28.0'")
