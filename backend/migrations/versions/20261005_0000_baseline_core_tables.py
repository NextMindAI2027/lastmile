"""Create the core tables that predate the Alembic history.

Revision ID: 20261005_0000
Revises:
Create Date: 2026-12-01

`users`, `shipments` and `bids` were created outside Alembic before the
first recorded revision. Without them, `alembic upgrade head` fails on an
empty database because revision 20261005_0002 adds a foreign key to
`users`. This baseline recreates the original schema, including the
legacy index names, so the rest of the chain can run from scratch.

The columns and types match the schema in use before revision
20261005_0001. Later revisions add the remaining columns, constraints
and indexes.
"""
from alembic import op
import sqlalchemy as sa


revision = "20261005_0000"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("email", sa.String(length=254), nullable=False),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("password", sa.String(length=128), nullable=False),
        sa.Column("role", sa.String(length=20), nullable=False),
        sa.Column("company", sa.String(length=160), nullable=False),
        sa.Column("phone", sa.String(length=32), nullable=False),
        sa.Column("bc_node_id", sa.String(length=160), nullable=False),
        sa.Column("public_key_b64", sa.Text(), nullable=False),
        sa.Column("rating_avg", sa.Numeric(3, 2), nullable=False),
        sa.Column("rating_count", sa.Integer(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("is_staff", sa.Boolean(), nullable=False),
        sa.Column("is_superuser", sa.Boolean(), nullable=False),
        sa.Column("is_verified", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_login", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("email", name="users_email_key"),
        sa.CheckConstraint("rating_count >= 0", name="users_rating_count_check"),
    )
    op.create_index("users_bc_node_id_56394af8", "users", ["bc_node_id"])
    op.create_index(
        "users_bc_node_id_56394af8_like",
        "users",
        ["bc_node_id"],
        postgresql_ops={"bc_node_id": "varchar_pattern_ops"},
    )
    op.create_index(
        "users_email_0ea73cca_like",
        "users",
        ["email"],
        postgresql_ops={"email": "varchar_pattern_ops"},
    )
    op.create_index("users_role_f0571928", "users", ["role"])
    op.create_index(
        "users_role_f0571928_like",
        "users",
        ["role"],
        postgresql_ops={"role": "varchar_pattern_ops"},
    )

    op.create_table(
        "shipments",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("nombre_resp_remitente", sa.String(length=160), nullable=False),
        sa.Column("empresa_remitente", sa.String(length=160), nullable=False),
        sa.Column("dir_recogida", sa.Text(), nullable=False),
        sa.Column("hora_recogida", sa.DateTime(timezone=True), nullable=False),
        sa.Column("prioridad", sa.String(length=20), nullable=False),
        sa.Column("hora_entrega_sugerida", sa.DateTime(timezone=True), nullable=True),
        sa.Column("dias_entrega", sa.SmallInteger(), nullable=True),
        sa.Column("peso_kg", sa.Numeric(8, 2), nullable=False),
        sa.Column("alto_cm", sa.Numeric(8, 2), nullable=False),
        sa.Column("ancho_cm", sa.Numeric(8, 2), nullable=False),
        sa.Column("largo_cm", sa.Numeric(8, 2), nullable=False),
        sa.Column("descripcion_contenido", sa.Text(), nullable=False),
        sa.Column("nota_paquete", sa.Text(), nullable=False),
        sa.Column("nombre_resp_destino", sa.String(length=160), nullable=False),
        sa.Column("empresa_destino", sa.String(length=160), nullable=False),
        sa.Column("hora_recibo_desde", sa.DateTime(timezone=True), nullable=False),
        sa.Column("hora_recibo_hasta", sa.DateTime(timezone=True), nullable=False),
        sa.Column("dir_entrega", sa.Text(), nullable=False),
        sa.Column("precio_aceptado", sa.Numeric(10, 2), nullable=True),
        sa.Column("moneda", sa.String(length=3), nullable=False),
        sa.Column("estado", sa.String(length=32), nullable=False),
        sa.Column("transportador_preferente_expira_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("hora_recogida_real", sa.DateTime(timezone=True), nullable=True),
        sa.Column("hora_entrega_real", sa.DateTime(timezone=True), nullable=True),
        sa.Column("estado_paquete_entrega", sa.String(length=32), nullable=False),
        sa.Column("observacion_receptor", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("destinatario_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("remitente_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("transportador_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("transportador_preferente_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(
            ["destinatario_id"],
            ["users.id"],
            name="shipments_destinatario_id_21330c28_fk_users_id",
            deferrable=True,
            initially="DEFERRED",
        ),
        sa.ForeignKeyConstraint(
            ["remitente_id"],
            ["users.id"],
            name="shipments_remitente_id_ff6da3b6_fk_users_id",
            deferrable=True,
            initially="DEFERRED",
        ),
        sa.ForeignKeyConstraint(
            ["transportador_id"],
            ["users.id"],
            name="shipments_transportador_id_bb2a3806_fk_users_id",
            deferrable=True,
            initially="DEFERRED",
        ),
        sa.ForeignKeyConstraint(
            ["transportador_preferente_id"],
            ["users.id"],
            name="shipments_transportador_preferente_id_8815abd1_fk_users_id",
            deferrable=True,
            initially="DEFERRED",
        ),
        sa.CheckConstraint("dias_entrega >= 0", name="shipments_dias_entrega_check"),
    )
    op.create_index("shipments_destinatario_id_21330c28", "shipments", ["destinatario_id"])
    op.create_index("shipments_estado_aae749_idx", "shipments", ["estado", "created_at"])
    op.create_index("shipments_estado_b2966dbf", "shipments", ["estado"])
    op.create_index(
        "shipments_estado_b2966dbf_like",
        "shipments",
        ["estado"],
        postgresql_ops={"estado": "varchar_pattern_ops"},
    )
    op.create_index("shipments_remiten_588eb8_idx", "shipments", ["remitente_id", "estado"])
    op.create_index("shipments_remitente_id_ff6da3b6", "shipments", ["remitente_id"])
    op.create_index("shipments_transpo_ace353_idx", "shipments", ["transportador_id", "estado"])
    op.create_index("shipments_transportador_id_bb2a3806", "shipments", ["transportador_id"])
    op.create_index(
        "shipments_transportador_preferente_id_8815abd1",
        "shipments",
        ["transportador_preferente_id"],
    )

    op.create_table(
        "bids",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("monto", sa.Numeric(10, 2), nullable=False),
        sa.Column("moneda", sa.String(length=3), nullable=False),
        sa.Column("estado", sa.String(length=12), nullable=False),
        sa.Column("nota", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("shipment_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("transportista_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "shipment_id",
            "transportista_id",
            name="uniq_bid_per_carrier_shipment",
        ),
        sa.ForeignKeyConstraint(
            ["shipment_id"],
            ["shipments.id"],
            name="bids_shipment_id_6b45c932_fk_shipments_id",
            deferrable=True,
            initially="DEFERRED",
        ),
        sa.ForeignKeyConstraint(
            ["transportista_id"],
            ["users.id"],
            name="bids_transportista_id_6a22c7b3_fk_users_id",
            deferrable=True,
            initially="DEFERRED",
        ),
    )
    op.create_index("bids_estado_03c09a77", "bids", ["estado"])
    op.create_index(
        "bids_estado_03c09a77_like",
        "bids",
        ["estado"],
        postgresql_ops={"estado": "varchar_pattern_ops"},
    )
    op.create_index("bids_shipmen_6ab17b_idx", "bids", ["shipment_id", "estado", "monto"])
    op.create_index("bids_shipment_id_6b45c932", "bids", ["shipment_id"])
    op.create_index("bids_transportista_id_6a22c7b3", "bids", ["transportista_id"])


def downgrade() -> None:
    op.drop_index("bids_transportista_id_6a22c7b3", table_name="bids")
    op.drop_index("bids_shipment_id_6b45c932", table_name="bids")
    op.drop_index("bids_shipmen_6ab17b_idx", table_name="bids")
    op.drop_index("bids_estado_03c09a77_like", table_name="bids")
    op.drop_index("bids_estado_03c09a77", table_name="bids")
    op.drop_table("bids")

    op.drop_index(
        "shipments_transportador_preferente_id_8815abd1",
        table_name="shipments",
    )
    op.drop_index("shipments_transportador_id_bb2a3806", table_name="shipments")
    op.drop_index("shipments_transpo_ace353_idx", table_name="shipments")
    op.drop_index("shipments_remitente_id_ff6da3b6", table_name="shipments")
    op.drop_index("shipments_remiten_588eb8_idx", table_name="shipments")
    op.drop_index("shipments_estado_b2966dbf_like", table_name="shipments")
    op.drop_index("shipments_estado_b2966dbf", table_name="shipments")
    op.drop_index("shipments_estado_aae749_idx", table_name="shipments")
    op.drop_index("shipments_destinatario_id_21330c28", table_name="shipments")
    op.drop_table("shipments")

    op.drop_index("users_role_f0571928_like", table_name="users")
    op.drop_index("users_role_f0571928", table_name="users")
    op.drop_index("users_email_0ea73cca_like", table_name="users")
    op.drop_index("users_bc_node_id_56394af8_like", table_name="users")
    op.drop_index("users_bc_node_id_56394af8", table_name="users")
    op.drop_table("users")
