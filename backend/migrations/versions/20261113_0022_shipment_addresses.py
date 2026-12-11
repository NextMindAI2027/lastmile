"""Add normalized shipment addresses and backfill existing shipments.

Revision ID: 20261113_0022
Revises: 20261112_0021
Create Date: 2026-11-13
"""
from datetime import datetime, timezone
from uuid import uuid4

import sqlalchemy as sa
from alembic import op


revision = "20261113_0022"
down_revision = "20261112_0021"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "addresses",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("country_code", sa.String(length=2), nullable=False),
        sa.Column("department", sa.String(length=100), nullable=False),
        sa.Column("city", sa.String(length=120), nullable=False),
        sa.Column("address_line", sa.Text(), nullable=False),
        sa.Column("formatted_address", sa.Text(), nullable=False),
        sa.Column("validation_status", sa.String(length=20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "validation_status IN ('VALIDATED', 'LEGACY')",
            name="ck_addresses_validation_status",
        ),
        sa.ForeignKeyConstraint(["country_code"], ["countries.code"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "country_code",
            "department",
            "city",
            "address_line",
            "validation_status",
            name="uq_addresses_normalized",
        ),
    )
    op.create_index(
        "ix_addresses_department_city",
        "addresses",
        ["department", "city"],
        unique=False,
    )
    op.create_table(
        "shipment_addresses",
        sa.Column("shipment_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("kind", sa.String(length=16), nullable=False),
        sa.Column("address_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "kind IN ('ORIGIN', 'DESTINATION')",
            name="ck_shipment_addresses_kind",
        ),
        sa.ForeignKeyConstraint(["address_id"], ["addresses.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["shipment_id"], ["shipments.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("shipment_id", "kind"),
    )
    op.create_index(
        "ix_shipment_addresses_address_id",
        "shipment_addresses",
        ["address_id"],
        unique=False,
    )

    _backfill_shipment_addresses()


def _backfill_shipment_addresses() -> None:
    connection = op.get_bind()
    shipments = sa.table(
        "shipments",
        sa.column("id", sa.Uuid(as_uuid=True)),
        sa.column("dir_recogida", sa.Text()),
        sa.column("dir_entrega", sa.Text()),
    )
    addresses = sa.table(
        "addresses",
        sa.column("id", sa.Uuid(as_uuid=True)),
        sa.column("country_code", sa.String()),
        sa.column("department", sa.String()),
        sa.column("city", sa.String()),
        sa.column("address_line", sa.Text()),
        sa.column("formatted_address", sa.Text()),
        sa.column("validation_status", sa.String()),
        sa.column("created_at", sa.DateTime(timezone=True)),
        sa.column("updated_at", sa.DateTime(timezone=True)),
    )
    shipment_addresses = sa.table(
        "shipment_addresses",
        sa.column("shipment_id", sa.Uuid(as_uuid=True)),
        sa.column("kind", sa.String()),
        sa.column("address_id", sa.Uuid(as_uuid=True)),
        sa.column("created_at", sa.DateTime(timezone=True)),
    )

    now = datetime.now(timezone.utc)
    cached_addresses: dict[str, object] = {}
    rows = connection.execute(
        sa.select(shipments.c.id, shipments.c.dir_recogida, shipments.c.dir_entrega)
    ).mappings()

    for row in rows:
        for kind, raw_address in (
            ("ORIGIN", row["dir_recogida"]),
            ("DESTINATION", row["dir_entrega"]),
        ):
            formatted_address = (raw_address or "").strip()
            cache_key = f"CO|{formatted_address}"
            address_id = cached_addresses.get(cache_key)
            if address_id is None:
                address_id = uuid4()
                cached_addresses[cache_key] = address_id
                connection.execute(
                    addresses.insert().values(
                        id=address_id,
                        country_code="CO",
                        department="",
                        city="",
                        address_line=formatted_address,
                        formatted_address=formatted_address,
                        validation_status="LEGACY",
                        created_at=now,
                        updated_at=now,
                    )
                )
            connection.execute(
                shipment_addresses.insert().values(
                    shipment_id=row["id"],
                    kind=kind,
                    address_id=address_id,
                    created_at=now,
                )
            )


def downgrade() -> None:
    op.drop_index("ix_shipment_addresses_address_id", table_name="shipment_addresses")
    op.drop_table("shipment_addresses")
    op.drop_index("ix_addresses_department_city", table_name="addresses")
    op.drop_table("addresses")
