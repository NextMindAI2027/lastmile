"""Add distancia_km to shipments.

Revision ID: 20261007_0005
Revises: 20261007_0004
Create Date: 2026-10-07
"""
from alembic import op
import sqlalchemy as sa

revision = "20261007_0005"
down_revision = "20261007_0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "shipments",
        sa.Column("distancia_km", sa.Numeric(8, 2), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("shipments", "distancia_km")