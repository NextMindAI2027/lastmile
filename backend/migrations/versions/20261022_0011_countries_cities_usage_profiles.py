"""Add countries, cities, usage type and multi-profile email support.

Revision ID: 20261022_0011
Revises: 20261021_0010
Create Date: 2026-10-22
"""
from alembic import op
import sqlalchemy as sa

revision = "20261022_0011"
down_revision = "20261021_0010"
branch_labels = None
depends_on = None


COUNTRIES = sa.table(
    "countries",
    sa.column("code", sa.String),
    sa.column("name", sa.String),
    sa.column("is_active", sa.Boolean),
)
CITIES = sa.table(
    "cities",
    sa.column("code", sa.String),
    sa.column("country_code", sa.String),
    sa.column("name", sa.String),
    sa.column("is_active", sa.Boolean),
)


def upgrade() -> None:
    op.create_table(
        "countries",
        sa.Column("code", sa.String(length=2), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("code"),
    )
    op.create_table(
        "cities",
        sa.Column("code", sa.String(length=8), nullable=False),
        sa.Column("country_code", sa.String(length=2), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["country_code"], ["countries.code"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("code"),
    )
    op.create_index("ix_cities_country_code", "cities", ["country_code"])

    op.bulk_insert(COUNTRIES, [{"code": "CO", "name": "Colombia", "is_active": True}])
    op.bulk_insert(CITIES, [
        {"code": "BOG", "country_code": "CO", "name": "Bogotá", "is_active": True},
        {"code": "MDE", "country_code": "CO", "name": "Medellín", "is_active": True},
    ])

    op.add_column("users", sa.Column("usage_type", sa.String(length=20), nullable=True))
    op.add_column("users", sa.Column("city_id", sa.String(length=8), nullable=True))
    op.execute("UPDATE users SET usage_type = 'personal' WHERE usage_type IS NULL")
    op.execute(
        """
        UPDATE users
        SET city_id = CASE
            WHEN lower(city) IN ('medellín', 'medellin') THEN 'MDE'
            ELSE 'BOG'
        END
        WHERE city_id IS NULL
        """
    )
    op.execute("UPDATE users SET city = 'Medellín', country = 'Colombia' WHERE city_id = 'MDE'")
    op.execute("UPDATE users SET city = 'Bogotá', country = 'Colombia' WHERE city_id = 'BOG'")
    op.alter_column(
        "users",
        "usage_type",
        existing_type=sa.String(length=20),
        nullable=False,
        server_default="personal",
    )
    op.alter_column(
        "users",
        "city_id",
        existing_type=sa.String(length=8),
        nullable=False,
        server_default="BOG",
    )
    op.create_check_constraint(
        "ck_users_usage_type", "users", "usage_type IN ('personal', 'empresarial')"
    )
    op.create_foreign_key(
        "fk_users_city_id_cities", "users", "cities", ["city_id"], ["code"], ondelete="RESTRICT"
    )
    op.create_index("ix_users_city_id", "users", ["city_id"])

    op.drop_constraint("users_email_key", "users", type_="unique")
    op.create_unique_constraint("uq_users_email_role", "users", ["email", "role"])


def downgrade() -> None:
    op.drop_constraint("uq_users_email_role", "users", type_="unique")
    op.create_unique_constraint("users_email_key", "users", ["email"])

    op.drop_index("ix_users_city_id", table_name="users")
    op.drop_constraint("fk_users_city_id_cities", "users", type_="foreignkey")
    op.drop_constraint("ck_users_usage_type", "users", type_="check")
    op.drop_column("users", "city_id")
    op.drop_column("users", "usage_type")

    op.drop_index("ix_cities_country_code", table_name="cities")
    op.drop_table("cities")
    op.drop_table("countries")
