"""Carga reproducible e idempotente de los datos base del sistema.

Uso:
    python -m app.db.seed

El script asume que el esquema ya existe (migraciones o baseline aplicado).
No contiene credenciales fijas: el administrador inicial se toma de
``ADMIN_EMAIL`` y ``ADMIN_PASSWORD``.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.bootstrap import ensure_admin_user
from app.auth.models import AccountType
from app.db.session import SessionLocal
from app.locations.models import City, Country
from app.profiles.models import Profile, ProfilePermission

logger = logging.getLogger(__name__)

ACCOUNT_TYPES = [
    {
        "id": 1,
        "name": "Freemium",
        "description": "Cuenta base con servicios adicionales informativos",
    },
    {
        "id": 2,
        "name": "Premium",
        "description": "Cuenta empresarial con servicios adicionales premium",
    },
]

PROFILES = [
    {
        "code": "remitente",
        "database_role": "remitente",
        "display_name": "Remitente",
        "description": "Crea envíos, selecciona ofertas y supervisa la entrega.",
        "is_active": True,
    },
    {
        "code": "transportista",
        "database_role": "transportista",
        "display_name": "Transportista",
        "description": "Presenta ofertas, recoge paquetes y actualiza su seguimiento.",
        "is_active": True,
    },
    {
        "code": "receptor",
        "database_role": "destinatario",
        "display_name": "Receptor",
        "description": "Consulta paquetes asignados y confirma su recepción y transacción.",
        "is_active": True,
    },
    {
        "code": "administrador",
        "database_role": "admin",
        "display_name": "Administrador",
        "description": "Supervisa operaciones, usuarios, transacciones, nodos y alertas.",
        "is_active": True,
    },
]

PERMISSIONS_BY_PROFILE: dict[str, list[tuple[str, str]]] = {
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
        ("reverse_logistics:create", "Crear solicitudes de logística inversa"),
        ("reverse_logistics:read_own", "Consultar solicitudes de logística inversa propias"),
        ("reverse_logistics:manage", "Gestionar solicitudes de logística inversa propias"),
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
        ("user:manage", "Crear, editar, cambiar rol y desactivar usuarios"),
        ("transaction:read_all", "Consultar transacciones"),
        ("network:read", "Supervisar nodos y estado de la red"),
        ("alert:manage", "Revisar y atender alertas del sistema"),
        ("rate:read", "Consultar la configuración de tarifas"),
        ("rate:manage", "Crear y modificar la configuración de tarifas"),
    ],
}

COUNTRIES = [{"code": "CO", "name": "Colombia", "is_active": True}]
CITIES = [
    {"code": "BOG", "country_code": "CO", "name": "Bogotá", "is_active": True},
    {"code": "MDE", "country_code": "CO", "name": "Medellín", "is_active": True},
    {"code": "PNAL", "country_code": "CO", "name": "Puente Nacional", "is_active": True},
    {"code": "GUAV", "country_code": "CO", "name": "Guavatá", "is_active": True},
    {"code": "VELE", "country_code": "CO", "name": "Vélez", "is_active": True},
    {"code": "BOLI", "country_code": "CO", "name": "Bolívar", "is_active": True},
    {"code": "BELL", "country_code": "CO", "name": "La Belleza", "is_active": True},
    {"code": "JESU", "country_code": "CO", "name": "Jesús María", "is_active": True},
    {"code": "SUCR", "country_code": "CO", "name": "Sucre", "is_active": True},
    {"code": "LAND", "country_code": "CO", "name": "Landázuri", "is_active": True},
    {"code": "CIMI", "country_code": "CO", "name": "Cimitarra", "is_active": True},
]


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _seed_account_types(db: Session) -> int:
    for data in ACCOUNT_TYPES:
        record = db.get(AccountType, data["id"])
        if record is None:
            record = db.scalar(select(AccountType).where(AccountType.name == data["name"]))
        if record is None:
            db.add(AccountType(created_at=_now(), **data))
        else:
            record.name = data["name"]
            record.description = data["description"]
    return len(ACCOUNT_TYPES)


def _seed_profiles(db: Session) -> int:
    for data in PROFILES:
        profile = db.get(Profile, data["code"])
        if profile is None:
            profile = Profile(created_at=_now(), **data)
            db.add(profile)
        else:
            profile.database_role = data["database_role"]
            profile.display_name = data["display_name"]
            profile.description = data["description"]
            profile.is_active = data["is_active"]
    return len(PROFILES)


def _seed_permissions(db: Session) -> int:
    total = 0
    for profile_code, permissions in PERMISSIONS_BY_PROFILE.items():
        for permission_code, description in permissions:
            permission = db.get(ProfilePermission, (profile_code, permission_code))
            if permission is None:
                db.add(
                    ProfilePermission(
                        profile_code=profile_code,
                        permission_code=permission_code,
                        description=description,
                    )
                )
            else:
                permission.description = description
            total += 1
    return total


def _seed_locations(db: Session) -> tuple[int, int]:
    for data in COUNTRIES:
        country = db.get(Country, data["code"])
        if country is None:
            db.add(Country(created_at=_now(), **data))
        else:
            country.name = data["name"]
            country.is_active = data["is_active"]

    for data in CITIES:
        city = db.get(City, data["code"])
        if city is None:
            db.add(City(created_at=_now(), **data))
        else:
            city.country_code = data["country_code"]
            city.name = data["name"]
            city.is_active = data["is_active"]
    return len(COUNTRIES), len(CITIES)


def seed_core_data(db: Session) -> dict[str, int]:
    """Inserta o actualiza catálogos base. Es seguro ejecutarlo varias veces."""
    countries, cities = _seed_locations(db)
    summary = {
        "countries": countries,
        "cities": cities,
        "account_types": _seed_account_types(db),
        "profiles": _seed_profiles(db),
        "permissions": _seed_permissions(db),
    }
    # El administrador se crea solo si no existe y hay credenciales en el entorno.
    db.flush()
    admin = ensure_admin_user(db)
    summary["admin"] = 1 if admin is not None else 0
    db.commit()
    logger.info("Seed base aplicado: %s", summary)
    return summary


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    with SessionLocal() as db:
        summary = seed_core_data(db)
    print("Datos base aplicados:")
    for name, count in summary.items():
        print(f"  {name}: {count}")


if __name__ == "__main__":
    main()
