"""Track unregistered recipients and third-party delivery data.

Revision ID: 20261031_0017
Revises: 20261027_0016
Create Date: 2026-10-31
"""
import sqlalchemy as sa
from alembic import op


revision = "20261031_0017"
down_revision = "20261027_0016"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "shipments",
        sa.Column("receptor_no_registrado", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column(
        "shipments",
        sa.Column("tercero_nombre", sa.String(length=160), nullable=False, server_default=""),
    )
    op.add_column(
        "shipments",
        sa.Column("tercero_documento", sa.String(length=40), nullable=False, server_default=""),
    )
    op.add_column(
        "shipments",
        sa.Column("tercero_telefono", sa.String(length=40), nullable=False, server_default=""),
    )
    op.add_column(
        "shipments",
        sa.Column("tercero_parentesco", sa.String(length=80), nullable=False, server_default=""),
    )
    op.execute(
        "UPDATE shipments SET receptor_no_registrado = true WHERE destinatario_id IS NULL"
    )


def downgrade() -> None:
    op.drop_column("shipments", "tercero_parentesco")
    op.drop_column("shipments", "tercero_telefono")
    op.drop_column("shipments", "tercero_documento")
    op.drop_column("shipments", "tercero_nombre")
    op.drop_column("shipments", "receptor_no_registrado")
