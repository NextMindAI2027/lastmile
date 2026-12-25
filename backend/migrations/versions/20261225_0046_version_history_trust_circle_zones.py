"""Register version 1.14.0 in version_history.

Revision ID: 20261225_0046
Revises: 20261225_0045
Create Date: 2026-12-25
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261225_0046"
down_revision = "20261225_0045"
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
                "version": "2026.12.25_1.14.0",
                "semantic_version": "1.14.0",
                "build_date": "2026.12.25",
                "change_type": "MINOR",
                "title": "Círculo de Confianza por departamento y ciudad",
                "changes": [
                    "Las zonas de ubicación ahora se asocian a un departamento y una ciudad "
                    "definidos al cargar el archivo geoJSON.",
                    "Al registrarse, la validación filtra primero las zonas del departamento "
                    "y la ciudad ingresados y luego comprueba la ubicación GPS contra esos "
                    "polígonos.",
                    "El registro muestra un mensaje de bienvenida si la ubicación está dentro "
                    "de una zona o advierte que las validaciones locales no podrán realizarse; "
                    "en ambos casos el registro se completa y se guarda la marca islocal.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.25_1.14.0'")
