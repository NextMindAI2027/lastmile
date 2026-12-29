"""Register version 1.28.7 in version_history.

Revision ID: 20261229_0068
Revises: 20261228_0067
Create Date: 2026-12-29
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261229_0068"
down_revision = "20261228_0067"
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
                "version": "2026.12.29_1.28.7",
                "semantic_version": "1.28.7",
                "build_date": "2026.12.29",
                "change_type": "PATCH",
                "title": "Ajustes de fuente, espacios y vista previa en AddressNumber",
                "changes": [
                    "Los campos «Número de vía» y «Número de placa» aumentan "
                    "su fuente un 20%, permiten espacios y conservan el formato "
                    "espaciado en la vista previa.",
                    "«Complemento» y «Número o valor del complemento» se "
                    "mantienen en la misma línea también en pantallas pequeñas.",
                    "La vista previa cambia su etiqueta a «Número completo» y "
                    "aumenta su fuente un 20%.",
                    "La validación de direcciones en frontend y backend acepta "
                    "sufijos alfabéticos separados por espacio tras el número "
                    "de placa.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.29_1.28.7'")
