"""Add servicios and tiempo_entrega to bids.

Revision ID: 20261007_0006
Revises: 20261007_0005
Create Date: 2026-10-07
"""
from alembic import op
import sqlalchemy as sa

revision = "20261007_0006"
down_revision = "20261007_0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("bids", sa.Column("tiempo_entrega", sa.String(length=80), nullable=False, server_default=""))
    op.add_column("bids", sa.Column("servicios", sa.Text(), nullable=False, server_default="[]"))


def downgrade() -> None:
    op.drop_column("bids", "servicios")
    op.drop_column("bids", "tiempo_entrega")