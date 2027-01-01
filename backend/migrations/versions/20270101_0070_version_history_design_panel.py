"""Register version 1.29.0 in version_history.

Revision ID: 20270101_0070
Revises: 20261229_0069
Create Date: 2027-01-01
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20270101_0070"
down_revision = "20261229_0069"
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
                "version": "2027.01.01_1.29.0",
                "semantic_version": "1.29.0",
                "build_date": "2027.01.01",
                "change_type": "MINOR",
                "title": "Opción Diseño en el Panel Admin con Flujograma, Arquitectura y Secuencia",
                "changes": [
                    "Nueva opción «Diseño» en el menú lateral del Panel Admin con los subitems Flujograma, Arquitectura y Secuencia.",
                    "Flujograma convertido a componente React interactivo con animación, detalle por paso y vista previa del formulario asociado.",
                    "Diagrama de arquitectura convertido a componente React interactivo con detalle por componente.",
                    "Diagrama de secuencia convertido a componente React interactivo que muestra el código de la función al hacer clic en cada interacción.",
                    "Los formularios reutilizados en la vista previa admiten modo embebido o de solo lectura sin alterar el layout del Panel Admin.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2027.01.01_1.29.0'")
