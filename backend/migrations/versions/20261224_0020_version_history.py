"""Create version_history table and seed registered application versions.

Revision ID: 20261224_0020
Revises: 20261223_0019
Create Date: 2026-12-24
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20261224_0020"
down_revision = "20261223_0019"
branch_labels = None
depends_on = None


VERSION_HISTORY_SEED = [
    {
        "version": "2026.12.24_1.0.0",
        "semantic_version": "1.0.0",
        "build_date": "2026.12.24",
        "change_type": "MAJOR",
        "title": "Línea base del control de versiones y rutas jerárquicas",
        "changes": [
            "Se implementó el formato de versión YYYY.MM.DD_X.Y.Z con fecha de compilación "
            "en America/Bogota.",
            "Se expuso la versión en /health, OpenAPI, login, registro y panel administrador.",
            "Se unificaron las vistas de rutas en una lista jerárquica expandible "
            "de ruta, parada y paquetes.",
            "Se ajustó el espaciado uniforme del formulario de inicio de sesión.",
        ],
    },
    {
        "version": "2026.12.24_1.1.0",
        "semantic_version": "1.1.0",
        "build_date": "2026.12.24",
        "change_type": "MINOR",
        "title": "Skill de control de versión semántica",
        "changes": [
            "Se creó la skill version-control con las reglas MAJOR, MINOR y PATCH.",
            "Se documentó en AGENTS.md la obligación de controlar la versión en cada cambio.",
        ],
    },
    {
        "version": "2026.12.24_1.2.0",
        "semantic_version": "1.2.0",
        "build_date": "2026.12.24",
        "change_type": "MINOR",
        "title": "Cambio de tema Dark/Light en el login",
        "changes": [
            "Se incorporó en el login el mismo botón de cambio de tema utilizado en el registro.",
            "La preferencia de tema se conserva en app-theme.",
        ],
    },
    {
        "version": "2026.12.24_1.2.1",
        "semantic_version": "1.2.1",
        "build_date": "2026.12.24",
        "change_type": "PATCH",
        "title": "Mejoras de contraste en el tema claro",
        "changes": [
            "Se corrigió el tema claro de notificaciones y su popup.",
            "Se mejoró el contraste de los nombres de los estados de envío.",
            "Se estandarizaron los botones primarios del modo claro con el estilo del login.",
        ],
    },
    {
        "version": "2026.12.24_1.3.0",
        "semantic_version": "1.3.0",
        "build_date": "2026.12.24",
        "change_type": "MINOR",
        "title": "Historial de versiones, tema claro en recibos y ayuda",
        "changes": [
            "Se creó la tabla version_history para almacenar versiones y cambios generados.",
            "Se agregó el endpoint /api/v1/admin/version-history.",
            "Se incorporó la vista Historial de versiones en el Panel Administrador.",
            "Se habilitó el tema claro en los recibos de envío y de ruta, incluidas "
            "evidencias y ventanas de calificación de actores.",
            "Se corrigió el contraste de estrellas, avisos y controles en las ventanas "
            "de calificación.",
            "Se conectó Configuración > Ayuda > Términos y condiciones con el componente Terms.",
            "Se agregaron los iconos de las opciones de envío en el Paso previo 01 "
            "de Cómo funciona.",
        ],
    },
]


def upgrade() -> None:
    op.create_table(
        "version_history",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("version", sa.String(length=64), nullable=False),
        sa.Column("semantic_version", sa.String(length=32), nullable=False),
        sa.Column("build_date", sa.String(length=10), nullable=False),
        sa.Column("change_type", sa.String(length=16), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("changes", sa.JSON(), server_default=sa.text("'[]'"), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint(
            "change_type IN ('MAJOR', 'MINOR', 'PATCH')",
            name="ck_version_history_change_type",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("version", name="uq_version_history_version"),
    )
    op.create_index(
        "ix_version_history_created_at",
        "version_history",
        ["created_at"],
        unique=False,
    )

    history_table = sa.table(
        "version_history",
        sa.column("version", sa.String),
        sa.column("semantic_version", sa.String),
        sa.column("build_date", sa.String),
        sa.column("change_type", sa.String),
        sa.column("title", sa.String),
        sa.column("changes", sa.JSON),
    )
    op.bulk_insert(history_table, VERSION_HISTORY_SEED)


def downgrade() -> None:
    op.drop_index("ix_version_history_created_at", table_name="version_history")
    op.drop_table("version_history")
