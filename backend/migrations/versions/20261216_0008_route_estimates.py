"""Add estimated route time calculated from accepted bid on pickup validation.

Revision ID: 20261216_0008
Revises: 20261216_0007
Create Date: 2026-12-16
"""
from alembic import op
import sqlalchemy as sa


revision = "20261216_0008"
down_revision = "20261216_0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "shipments",
        sa.Column("tiempo_estimado_recorrido_segundos", sa.Integer(), nullable=True),
    )
    op.add_column(
        "shipments",
        sa.Column("hora_entrega_estimada", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("shipments", "hora_entrega_estimada")
    op.drop_column("shipments", "tiempo_estimado_recorrido_segundos")
