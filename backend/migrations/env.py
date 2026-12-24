import re
from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

from app.admin import version_history as admin_version_history_models  # noqa: F401 - registra historial de versiones
from app.alarms import models as alarm_models  # noqa: F401 - registra alarmas del sistema
from app.auth import models as auth_models  # noqa: F401 - registra metadata de usuarios
from app.chat import models as chat_models  # noqa: F401 - registra metadata de chat
from app.commissions import models as commission_models  # noqa: F401 - registra cuentas y liquidaciones de comisiones
from app.core.config import settings
from app.db.session import Base
from app.events import models  # noqa: F401 - registra metadata de eventos
from app.geo import models as geo_models  # noqa: F401 - registra zonas de geolocalización
from app.incidents import models as incident_models  # noqa: F401 - registra metadata de incidentes
from app.incidents import support as incident_support_models  # noqa: F401 - registra apoyo a incidentes
from app.locations import models as location_models  # noqa: F401 - registra metadata de ubicaciones
from app.notifications import models as notification_models  # noqa: F401 - registra lecturas de notificaciones
from app.profiles import models as profile_models  # noqa: F401 - registra metadata de perfiles
from app.rates import models as rate_models  # noqa: F401 - registra metadata de tarifas
from app.ratings import models as rating_models  # noqa: F401 - registra metadata de calificaciones
from app.referrals import models as referral_models  # noqa: F401 - registra metadata de referidos
from app.shipments import models as shipment_models  # noqa: F401 - registra metadata de envíos
from app.shipping_routes import models as shipping_route_models  # noqa: F401 - registra metadata de rutas
from app.system_settings import models as system_settings_models  # noqa: F401 - registra configuración global
from app.vehicles import models as vehicle_models  # noqa: F401 - registra metadata de vehículos

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

config.set_main_option("sqlalchemy.url", settings.database_url.replace("%", "%%"))
target_metadata = Base.metadata

# Tablas e índices que pertenecen al esquema histórico y no al modelo actual.
# Se excluyen de ``autogenerate`` para que no proponga borrarlos.
LEGACY_TABLES = {
    "auth_group",
    "auth_group_permissions",
    "auth_permission",
    "blockchain_outbox",
    "chat_messages",
    "chat_rooms",
    "django_admin_log",
    "django_content_type",
    "django_migrations",
    "django_session",
    "documents",
    "notifications",
    "qr_tokens",
    "rankings",
}
_LEGACY_INDEX_PATTERN = re.compile(r"_[0-9a-f]{6,8}(?:_like|_idx)?$")


def include_object(object_, name, type_, reflected, compare_to):
    if type_ == "table" and name in LEGACY_TABLES:
        return False
    if type_ == "index" and reflected and _LEGACY_INDEX_PATTERN.search(name or ""):
        return False
    return True


def run_migrations_offline() -> None:
    context.configure(
        url=settings.database_url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
        include_object=include_object,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = engine_from_config(
        {"sqlalchemy.url": settings.database_url},
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
            include_object=include_object,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
