"""Store photo and GPS evidence captured before generating the pickup QR.

Revision ID: 20261103_0019
Revises: 20261102_0018
Create Date: 2026-11-03
"""
import sqlalchemy as sa
from alembic import op


revision = "20261103_0019"
down_revision = "20261102_0018"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "shipments",
        sa.Column("recogida_latitud", sa.Numeric(precision=10, scale=7), nullable=True),
    )
    op.add_column(
        "shipments",
        sa.Column("recogida_longitud", sa.Numeric(precision=10, scale=7), nullable=True),
    )
    op.add_column(
        "shipments",
        sa.Column("recogida_precision_m", sa.Numeric(precision=8, scale=2), nullable=True),
    )
    op.add_column(
        "shipments",
        sa.Column("recogida_evidencia_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("shipments", "recogida_evidencia_at")
    op.drop_column("shipments", "recogida_precision_m")
    op.drop_column("shipments", "recogida_longitud")
    op.drop_column("shipments", "recogida_latitud")
