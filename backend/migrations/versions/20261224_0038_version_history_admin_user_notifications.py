"""Register version 1.11.0 in version_history.

Revision ID: 20261224_0038
Revises: 20261224_0037
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0038"
down_revision = "20261224_0037"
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
                "version": "2026.12.24_1.11.0",
                "semantic_version": "1.11.0",
                "build_date": "2026.12.24",
                "change_type": "MINOR",
                "title": "Configuración de notificaciones de usuarios desde Panel Admin",
                "changes": [
                    "Se agregó el botón Notificaciones en Panel Admin → Usuarios.",
                    "El botón abre el mismo componente de preferencias de notificaciones "
                    "para activar o desactivar las notificaciones de cada usuario.",
                    "Se agregaron endpoints administrativos para consultar y actualizar "
                    "las preferencias de notificaciones por usuario.",
                ],
            },
        ],
    )


def downgrade() -> None:
    op.execute("DELETE FROM version_history WHERE version = '2026.12.24_1.11.0'")
