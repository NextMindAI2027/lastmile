"""Add permissions required by the administrative user and rate panels.

Revision ID: 20261211_0002
Revises: 20261211_0001
Create Date: 2026-12-11

The permission catalog is now enforced by the administrative endpoints. These
rows keep the administrator profile able to manage users and tariffs after the
catalog is applied.
"""
from alembic import op
import sqlalchemy as sa


revision = "20261211_0002"
down_revision = "20261211_0001"
branch_labels = None
depends_on = None


PERMISSIONS = [
    (
        "user:manage",
        "Crear, editar, cambiar rol y desactivar usuarios",
    ),
    (
        "rate:read",
        "Consultar la configuración de tarifas",
    ),
    (
        "rate:manage",
        "Crear y modificar la configuración de tarifas",
    ),
]


def upgrade() -> None:
    for code, description in PERMISSIONS:
        op.execute(
            sa.text(
                """
                INSERT INTO profile_permissions (profile_code, permission_code, description)
                SELECT 'administrador', :code, :description
                WHERE NOT EXISTS (
                    SELECT 1
                    FROM profile_permissions
                    WHERE profile_code = 'administrador'
                      AND permission_code = :code
                )
                """
            ).bindparams(code=code, description=description)
        )


def downgrade() -> None:
    op.execute(
        sa.text(
            """
            DELETE FROM profile_permissions
            WHERE profile_code = 'administrador'
              AND permission_code IN ('user:manage', 'rate:read', 'rate:manage')
            """
        )
    )
