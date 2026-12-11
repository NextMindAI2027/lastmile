"""Add operational profiles and their permission catalog.

Revision ID: 20261005_0002
Revises: 20261005_0001
Create Date: 2026-10-05
"""
from alembic import op
import sqlalchemy as sa

revision = "20261005_0002"
down_revision = "20261005_0001"
branch_labels = None
depends_on = None


PROFILES = sa.table(
    "profiles",
    sa.column("code", sa.String),
    sa.column("database_role", sa.String),
    sa.column("display_name", sa.String),
    sa.column("description", sa.String),
    sa.column("is_active", sa.Boolean),
)
PERMISSIONS = sa.table(
    "profile_permissions",
    sa.column("profile_code", sa.String),
    sa.column("permission_code", sa.String),
    sa.column("description", sa.String),
)


def upgrade() -> None:
    op.create_table(
        "profiles",
        sa.Column("code", sa.String(length=32), nullable=False),
        sa.Column("database_role", sa.String(), nullable=False),
        sa.Column("display_name", sa.String(length=80), nullable=False),
        sa.Column("description", sa.String(length=500), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("code"),
        sa.UniqueConstraint("database_role", name="uq_profiles_database_role"),
    )
    op.create_table(
        "profile_permissions",
        sa.Column("profile_code", sa.String(length=32), nullable=False),
        sa.Column("permission_code", sa.String(length=100), nullable=False),
        sa.Column("description", sa.String(length=250), nullable=False),
        sa.ForeignKeyConstraint(["profile_code"], ["profiles.code"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("profile_code", "permission_code"),
    )
    op.bulk_insert(PROFILES, [
        {"code": "remitente", "database_role": "remitente", "display_name": "Remitente",
         "description": "Crea envíos, selecciona ofertas y supervisa la entrega.", "is_active": True},
        {"code": "transportista", "database_role": "transportista", "display_name": "Transportista",
         "description": "Presenta ofertas, recoge paquetes y actualiza su seguimiento.", "is_active": True},
        {"code": "receptor", "database_role": "destinatario", "display_name": "Receptor",
         "description": "Consulta paquetes asignados y confirma su recepción y transacción.", "is_active": True},
        {"code": "administrador", "database_role": "admin", "display_name": "Administrador",
         "description": "Supervisa operaciones, usuarios, transacciones, nodos y alertas.", "is_active": True},
    ])

    rows = []
    permissions_by_profile = {
        "remitente": [
            ("shipment:create", "Crear solicitudes de envío"),
            ("shipment:read_own", "Consultar y filtrar envíos propios"),
            ("bid:read", "Consultar ofertas recibidas"),
            ("bid:accept", "Aceptar una oferta de transporte"),
            ("qr:create", "Generar y compartir códigos QR de asignación"),
            ("tracking:read", "Consultar el seguimiento y la línea de tiempo"),
            ("chat:read_write", "Conversar con participantes del envío"),
            ("notification:read", "Consultar notificaciones"),
            ("wallet:read", "Consultar la billetera y sus transacciones"),
        ],
        "transportista": [
            ("shipment:search", "Buscar envíos disponibles"),
            ("bid:create", "Presentar ofertas de transporte"),
            ("bid:withdraw_own", "Retirar ofertas propias"),
            ("pickup:confirm", "Confirmar la recogida del paquete"),
            ("tracking:update_assigned", "Actualizar el seguimiento de envíos asignados"),
            ("tracking:read_assigned", "Consultar el seguimiento de envíos asignados"),
            ("qr:scan", "Escanear códigos QR de recogida"),
            ("attachment:create", "Adjuntar documentos y fotografías"),
            ("chat:read_write", "Conversar con participantes del envío"),
        ],
        "receptor": [
            ("shipment:read_assigned", "Consultar paquetes dirigidos al receptor"),
            ("qr:scan", "Escanear y consultar códigos QR"),
            ("delivery:inspect", "Registrar la inspección del paquete"),
            ("delivery:confirm", "Confirmar recepción y firma"),
            ("transaction:confirm", "Confirmar o rechazar la transacción de entrega"),
            ("rating:create", "Calificar el servicio de transporte"),
            ("chat:read_write", "Conversar con participantes del envío"),
            ("notification:read", "Consultar notificaciones"),
        ],
        "administrador": [
            ("dashboard:read_all", "Consultar métricas globales"),
            ("shipment:read_all", "Monitorear todos los envíos"),
            ("user:read_all", "Consultar usuarios"),
            ("transaction:read_all", "Consultar transacciones"),
            ("network:read", "Supervisar nodos y estado de la red"),
            ("alert:manage", "Revisar y atender alertas del sistema"),
        ],
    }
    for profile_code, permissions in permissions_by_profile.items():
        rows.extend({"profile_code": profile_code, "permission_code": code, "description": description}
                    for code, description in permissions)
    op.bulk_insert(PERMISSIONS, rows)

    op.create_foreign_key(
        "fk_users_role_profiles_database_role",
        "users",
        "profiles",
        ["role"],
        ["database_role"],
    )


def downgrade() -> None:
    op.drop_constraint("fk_users_role_profiles_database_role", "users", type_="foreignkey")
    op.drop_table("profile_permissions")
    op.drop_table("profiles")
