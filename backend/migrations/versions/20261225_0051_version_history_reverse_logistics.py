"""Register version 1.16.0 in version_history.

Revision ID: 20261225_0051
Revises: 20261225_0050
Create Date: 2026-12-25
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261225_0051"
down_revision = "20261225_0050"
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
                "version": "2026.12.25_1.16.0",
                "semantic_version": "1.16.0",
                "build_date": "2026.12.25",
                "change_type": "MINOR",
                "title": "Logística Inversa con recogida autónoma",
                "changes": [
                    "El receptor puede crear solicitudes de Logística Inversa para recoger "
                    "un paquete en un lugar específico y entregarlo a sí mismo, a otro "
                    "receptor registrado o a un destinatario no registrado.",
                    "Se reutilizan pujas, asignación, cobro, comisiones, chat, notificaciones, "
                    "recibo y cierre del flujo estándar.",
                    "El transportista registra la recogida autónoma con foto del paquete, "
                    "firma en pantalla, GPS y datos de quien entrega clasificado como tercero.",
                    "La opción de Logística Inversa solo se muestra a los actores receptores.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.25_1.16.0'")
