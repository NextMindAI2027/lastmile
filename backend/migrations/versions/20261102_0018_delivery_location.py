"""Store GPS location captured during third-party delivery.

Revision ID: 20261102_0018
Revises: 20261031_0017
Create Date: 2026-11-02
"""
import sqlalchemy as sa
from alembic import op


revision = "20261102_0018"
down_revision = "20261031_0017"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "shipments",
        sa.Column("entrega_latitud", sa.Numeric(precision=10, scale=7), nullable=True),
    )
    op.add_column(
        "shipments",
        sa.Column("entrega_longitud", sa.Numeric(precision=10, scale=7), nullable=True),
    )
    op.add_column(
        "shipments",
        sa.Column("entrega_precision_m", sa.Numeric(precision=8, scale=2), nullable=True),
    )
    op.add_column(
        "shipments",
        sa.Column("entrega_direccion", sa.Text(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("shipments", "entrega_direccion")
    op.drop_column("shipments", "entrega_precision_m")
    op.drop_column("shipments", "entrega_longitud")
    op.drop_column("shipments", "entrega_latitud")
