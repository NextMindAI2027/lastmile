"""Add a session version to revoke access tokens.

Revision ID: 20261202_0039
Revises: 20261130_0038
Create Date: 2026-12-02

Every access token carries the user's ``token_version``. Incrementing the
column invalidates all tokens issued before the change, which lets the API
revoke sessions on logout, password change or an administrative action.
"""
from alembic import op
import sqlalchemy as sa


revision = "20261202_0039"
down_revision = "20261130_0038"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("token_version", sa.Integer(), nullable=False, server_default="0"),
    )


def downgrade() -> None:
    op.drop_column("users", "token_version")
