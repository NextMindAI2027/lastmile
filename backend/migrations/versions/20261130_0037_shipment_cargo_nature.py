"""Store the cargo nature of each shipment.

Revision ID: 20261130_0037
Revises: 20261128_0036
Create Date: 2026-11-30
"""
import sqlalchemy as sa
from alembic import op


revision = "20261130_0037"
down_revision = "20261128_0036"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "shipments",
        sa.Column(
            "naturaleza_carga",
            sa.String(length=40),
            nullable=False,
            server_default="Paquetería",
        ),
    )


def downgrade() -> None:
    op.drop_column("shipments", "naturaleza_carga")
