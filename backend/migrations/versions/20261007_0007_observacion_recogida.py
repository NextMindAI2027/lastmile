"""Add observacion_recogida to shipments.

Revision ID: 20261007_0007
Revises: 20261007_0006
Create Date: 2026-10-07
"""
from alembic import op
import sqlalchemy as sa

revision = "20261007_0007"
down_revision = "20261007_0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("shipments", sa.Column("observacion_recogida", sa.Text(), nullable=False, server_default=""))


def downgrade() -> None:
    op.drop_column("shipments", "observacion_recogida")
