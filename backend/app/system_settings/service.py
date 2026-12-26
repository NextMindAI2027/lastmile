import logging
from datetime import UTC, datetime
from typing import Any

from pydantic import ValidationError
from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL, make_url
from sqlalchemy.orm import Session

from app.core.config import settings
from app.email.config import EmailSettings, apply_email_settings, email_settings
from app.system_settings.models import SystemSettings
from app.system_settings.schemas import (
    AdminSystemSettingsRead,
    DatabaseConfigRead,
    DatabaseConfigUpdate,
    DatabaseTestResult,
    EmailConfigRead,
    EmailConfigUpdate,
    GlobalSettingsRead,
    GlobalSettingsUpdate,
    MenuConfig,
    MenuOptionsRead,
)

logger = logging.getLogger(__name__)

SYSTEM_SETTINGS_ID = 1
SYSTEM_SETTINGS_SCHEMA_VERSION = 1
_DEFAULT_SSL_MODE = "prefer"


class SettingsUpdateError(ValueError):
    pass


def _validation_message(exc: ValidationError) -> str:
    messages = [str(error.get("msg") or "Valor inválido") for error in exc.errors()]
    return "; ".join(messages) or "Configuración inválida"


def _get_row(db: Session) -> SystemSettings | None:
    return db.get(SystemSettings, SYSTEM_SETTINGS_ID)


def _ensure_row(db: Session, row: SystemSettings | None, admin_id: str) -> SystemSettings:
    now = datetime.now(UTC)
    if row is None:
        row = SystemSettings(
            id=SYSTEM_SETTINGS_ID,
            email_config={},
            global_config={},
            database_config={},
            menu_config={},
            schema_version=SYSTEM_SETTINGS_SCHEMA_VERSION,
            updated_by=admin_id,
            created_at=now,
            updated_at=now,
        )
        db.add(row)
        return row
    row.updated_by = admin_id
    row.updated_at = now
    return row


def _email_config_from_runtime() -> dict[str, Any]:
    return {
        "enabled": bool(email_settings.enabled),
        "smtp_host": email_settings.smtp_host,
        "smtp_port": email_settings.smtp_port,
        "smtp_username": email_settings.smtp_username,
        "smtp_password": email_settings.smtp_password.get_secret_value(),
        "smtp_use_starttls": bool(email_settings.smtp_use_starttls),
        "smtp_use_ssl": bool(email_settings.smtp_use_ssl),
        "smtp_timeout_seconds": float(email_settings.smtp_timeout_seconds),
        "from_address": email_settings.from_address,
        "from_name": email_settings.from_name,
    }


def _effective_email_config(row: SystemSettings | None) -> dict[str, Any]:
    defaults = _email_config_from_runtime()
    if row is not None and isinstance(row.email_config, dict) and row.email_config:
        defaults.update({key: value for key, value in row.email_config.items() if key in defaults})
    return defaults


def _email_read(config: dict[str, Any]) -> EmailConfigRead:
    return EmailConfigRead(
        enabled=bool(config.get("enabled", False)),
        is_transition_emails=bool(settings.is_transition_emails),
        smtp_host=str(config.get("smtp_host", "")),
        smtp_port=int(config.get("smtp_port", 587)),
        smtp_username=str(config.get("smtp_username", "")),
        smtp_use_starttls=bool(config.get("smtp_use_starttls", True)),
        smtp_use_ssl=bool(config.get("smtp_use_ssl", False)),
        smtp_timeout_seconds=float(config.get("smtp_timeout_seconds", 10.0)),
        from_address=str(config.get("from_address", "")),
        from_name=str(config.get("from_name", "Envío Fácil")),
        smtp_password_configured=bool(str(config.get("smtp_password", ""))),
    )


def _load_email_config(db: Session) -> dict[str, Any]:
    return _effective_email_config(_get_row(db))


def update_email_config(
    db: Session,
    payload: EmailConfigUpdate,
    *,
    admin_id: str,
) -> EmailConfigRead:
    row = _get_row(db)
    effective = _effective_email_config(row)
    raw = payload.model_dump(exclude_unset=True)
    for field_name in (
        "enabled",
        "smtp_host",
        "smtp_port",
        "smtp_use_starttls",
        "smtp_use_ssl",
        "smtp_timeout_seconds",
        "from_address",
        "from_name",
        "smtp_username",
    ):
        value = raw.get(field_name)
        if value is None:
            continue
        if isinstance(value, str):
            value = value.strip()
        effective[field_name] = value

    password = raw.get("smtp_password")
    if payload.clear_password:
        effective["smtp_password"] = ""
    elif isinstance(password, str) and password:
        effective["smtp_password"] = password
    elif not str(effective.get("smtp_username", "")).strip() and password is None:
        effective["smtp_password"] = ""

    try:
        validated = EmailSettings(**effective)
    except ValidationError as exc:
        raise SettingsUpdateError(_validation_message(exc)) from exc

    apply_email_settings(validated.model_dump())
    if payload.is_transition_emails is not None:
        settings.is_transition_emails = bool(payload.is_transition_emails)
    stored = _email_config_from_runtime()
    row = _ensure_row(db, row, admin_id)
    row.email_config = stored
    if payload.is_transition_emails is not None:
        row.global_config = _global_config_from_runtime()
    row.schema_version = SYSTEM_SETTINGS_SCHEMA_VERSION
    db.commit()
    db.refresh(row)
    return _email_read(stored)


def _global_config_from_runtime() -> dict[str, Any]:
    return {
        "is_doble_opt_in": bool(settings.is_doble_opt_in),
        "is_transition_emails": bool(settings.is_transition_emails),
        "is_guest": bool(settings.is_guest),
        "blockchain_on": bool(settings.blockchain_on),
        "validate_delivery_location": bool(settings.validate_delivery_location),
        "frontend_url": settings.frontend_url,
        "timezone": settings.timezone,
    }


def _effective_global_config(row: SystemSettings | None) -> dict[str, Any]:
    defaults = _global_config_from_runtime()
    if row is not None and isinstance(row.global_config, dict) and row.global_config:
        defaults.update({key: value for key, value in row.global_config.items() if key in defaults})
    return defaults


def _global_read(config: dict[str, Any]) -> GlobalSettingsRead:
    return GlobalSettingsRead(
        is_doble_opt_in=bool(config.get("is_doble_opt_in", True)),
        is_transition_emails=bool(config.get("is_transition_emails", True)),
        is_guest=bool(config.get("is_guest", False)),
        blockchain_on=bool(config.get("blockchain_on", True)),
        validate_delivery_location=bool(config.get("validate_delivery_location", False)),
        frontend_url=str(config.get("frontend_url", "")),
        timezone=str(config.get("timezone") or "America/Bogota"),
    )


def apply_global_config(config: dict[str, Any]) -> None:
    if "is_doble_opt_in" in config:
        settings.is_doble_opt_in = bool(config["is_doble_opt_in"])
    if "is_transition_emails" in config:
        settings.is_transition_emails = bool(config["is_transition_emails"])
    if "is_guest" in config:
        settings.is_guest = bool(config["is_guest"])
    if "blockchain_on" in config:
        settings.blockchain_on = 1 if bool(config["blockchain_on"]) else 0
    if "validate_delivery_location" in config:
        settings.validate_delivery_location = bool(config["validate_delivery_location"])
    if "frontend_url" in config and config["frontend_url"] is not None:
        settings.frontend_url = str(config["frontend_url"]).strip().rstrip("/")
    if "timezone" in config and config["timezone"] is not None:
        settings.timezone = str(config["timezone"]).strip()


def update_global_config(
    db: Session,
    payload: GlobalSettingsUpdate,
    *,
    admin_id: str,
) -> GlobalSettingsRead:
    row = _get_row(db)
    effective = _effective_global_config(row)
    for field_name, value in payload.model_dump(exclude_unset=True).items():
        if value is not None:
            effective[field_name] = value
    apply_global_config(effective)
    stored = _global_config_from_runtime()
    row = _ensure_row(db, row, admin_id)
    row.global_config = stored
    row.schema_version = SYSTEM_SETTINGS_SCHEMA_VERSION
    db.commit()
    db.refresh(row)
    return _global_read(stored)


def _database_defaults() -> dict[str, Any]:
    try:
        url = make_url(settings.database_url)
    except Exception:
        return {
            "host": "localhost",
            "port": 5432,
            "database": "",
            "username": "",
            "password": "",
            "ssl_mode": _DEFAULT_SSL_MODE,
        }
    ssl_mode = str(url.query.get("sslmode") or _DEFAULT_SSL_MODE)
    if ssl_mode not in {"disable", "prefer", "require", "verify-ca", "verify-full"}:
        ssl_mode = _DEFAULT_SSL_MODE
    return {
        "host": url.host or "localhost",
        "port": int(url.port or 5432),
        "database": url.database or "",
        "username": url.username or "",
        "password": url.password or "",
        "ssl_mode": ssl_mode,
    }


def _effective_database_config(row: SystemSettings | None) -> dict[str, Any]:
    defaults = _database_defaults()
    if row is not None and isinstance(row.database_config, dict) and row.database_config:
        defaults.update(
            {key: value for key, value in row.database_config.items() if key in defaults}
        )
    return defaults


def _database_url(config: dict[str, Any], *, hide_password: bool = False) -> URL:
    query = {}
    ssl_mode = str(config.get("ssl_mode") or _DEFAULT_SSL_MODE)
    if ssl_mode:
        query["sslmode"] = ssl_mode
    url = URL.create(
        drivername="postgresql+psycopg",
        username=str(config.get("username") or "") or None,
        password=str(config.get("password") or "") or None,
        host=str(config.get("host") or "") or None,
        port=int(config.get("port") or 5432),
        database=str(config.get("database") or "") or None,
        query=query,
    )
    return url


def _database_read(config: dict[str, Any]) -> DatabaseConfigRead:
    ssl_mode = str(config.get("ssl_mode") or _DEFAULT_SSL_MODE)
    if ssl_mode not in {"disable", "prefer", "require", "verify-ca", "verify-full"}:
        ssl_mode = _DEFAULT_SSL_MODE
    url = _database_url(config)
    return DatabaseConfigRead(
        host=str(config.get("host", "")),
        port=int(config.get("port", 5432)),
        database=str(config.get("database", "")),
        username=str(config.get("username", "")),
        ssl_mode=ssl_mode,
        password_configured=bool(str(config.get("password", ""))),
        database_url=url.render_as_string(hide_password=True),
    )


def _merge_database_update(
    effective: dict[str, Any],
    payload: DatabaseConfigUpdate,
) -> dict[str, Any]:
    raw = payload.model_dump(exclude_unset=True)
    for field_name in ("host", "port", "database", "username", "ssl_mode"):
        value = raw.get(field_name)
        if value is None:
            continue
        if isinstance(value, str):
            value = value.strip()
        effective[field_name] = value
    password = raw.get("password")
    if payload.clear_password:
        effective["password"] = ""
    elif isinstance(password, str) and password:
        effective["password"] = password
    return effective


def update_database_config(
    db: Session,
    payload: DatabaseConfigUpdate,
    *,
    admin_id: str,
) -> DatabaseConfigRead:
    row = _get_row(db)
    effective = _merge_database_update(_effective_database_config(row), payload)
    if not str(effective.get("database", "")).strip():
        raise SettingsUpdateError("El nombre de la base de datos es obligatorio")
    if not str(effective.get("username", "")).strip():
        raise SettingsUpdateError("El usuario de la base de datos es obligatorio")
    stored = dict(effective)
    row = _ensure_row(db, row, admin_id)
    row.database_config = stored
    row.schema_version = SYSTEM_SETTINGS_SCHEMA_VERSION
    db.commit()
    db.refresh(row)
    return _database_read(stored)


def test_database_config(
    db: Session,
    payload: DatabaseConfigUpdate | None = None,
) -> DatabaseTestResult:
    effective = _effective_database_config(_get_row(db))
    if payload is not None:
        effective = _merge_database_update(effective, payload)
    if not str(effective.get("database", "")).strip():
        return DatabaseTestResult(ok=False, message="El nombre de la base de datos es obligatorio")
    url = _database_url(effective)
    engine = None
    try:
        engine = create_engine(
            url,
            pool_pre_ping=True,
            connect_args={"connect_timeout": 5},
        )
        with engine.connect() as connection:
            version = connection.scalar(text("SELECT version()"))
        return DatabaseTestResult(
            ok=True,
            message=f"Conexión exitosa: {version}",
        )
    except Exception as exc:
        return DatabaseTestResult(
            ok=False,
            message=f"No se pudo conectar: {type(exc).__name__}: {exc}",
        )
    finally:
        if engine is not None:
            engine.dispose()


_MENU_OPTION_KEYS = (
    "single_package",
    "multi_package",
    "cargo_single",
    "cargo_multiple",
)
_MENU_ROLES = ("remitente", "transportista", "receptor")
_MENU_ACCOUNTS = ("freemium", "premium")
_MENU_USAGES = ("personal", "empresarial")


def _menu_option_default(option_key: str, account: str, usage: str) -> bool:
    if option_key == "single_package":
        return True
    if option_key == "multi_package":
        return account == "premium" or usage == "empresarial"
    return usage == "empresarial"


def default_menu_config() -> MenuConfig:
    """Mantiene la visibilidad histórica del menú cuando aún no hay configuración."""
    payload: dict[str, Any] = {}
    for option_key in _MENU_OPTION_KEYS:
        payload[option_key] = {}
        for role in _MENU_ROLES:
            payload[option_key][role] = {}
            for account in _MENU_ACCOUNTS:
                payload[option_key][role][account] = {}
                for usage in _MENU_USAGES:
                    payload[option_key][role][account][usage] = _menu_option_default(
                        option_key, account, usage
                    )
    return MenuConfig.model_validate(payload)


def _merge_dicts(base: dict[str, Any], override: dict[str, Any]) -> dict[str, Any]:
    merged = {
        key: (_merge_dicts(value, {}) if isinstance(value, dict) else value)
        for key, value in base.items()
    }
    for key, value in override.items():
        if key not in merged:
            continue
        if isinstance(merged[key], dict) and isinstance(value, dict):
            merged[key] = _merge_dicts(merged[key], value)
        else:
            merged[key] = value
    return merged


def _effective_menu_config(row: SystemSettings | None) -> MenuConfig:
    defaults = default_menu_config().model_dump()
    stored = row.menu_config if row is not None and isinstance(row.menu_config, dict) else {}
    if not stored:
        return MenuConfig.model_validate(defaults)
    try:
        return MenuConfig.model_validate(_merge_dicts(defaults, stored))
    except ValidationError:
        logger.warning("Configuración de menú inválida en base de datos; se usan valores por defecto")
        return MenuConfig.model_validate(defaults)


def update_menu_config(
    db: Session,
    payload: MenuConfig,
    *,
    admin_id: str,
) -> MenuConfig:
    row = _get_row(db)
    row = _ensure_row(db, row, admin_id)
    row.menu_config = payload.model_dump()
    row.schema_version = SYSTEM_SETTINGS_SCHEMA_VERSION
    db.commit()
    db.refresh(row)
    return payload


def resolve_menu_options(db: Session, user) -> MenuOptionsRead:
    config = _effective_menu_config(_get_row(db))
    role = str(getattr(user, "role", "") or "").strip().lower()
    if role not in _MENU_ROLES:
        role = "remitente"
    account_name = str(getattr(user, "account_type", "") or "").strip().lower()
    account_id = int(getattr(user, "account_type_id", 1) or 1)
    account = "premium" if account_name == "premium" or account_id == 2 else "freemium"
    usage_name = str(getattr(user, "usage_type", "") or "").strip().lower()
    usage = "empresarial" if usage_name == "empresarial" else "personal"
    options: dict[str, bool] = {}
    for option_key in _MENU_OPTION_KEYS:
        role_config = getattr(getattr(config, option_key), role)
        account_config = getattr(role_config, account)
        options[option_key] = bool(getattr(account_config, usage))
    return MenuOptionsRead(**options)


def get_settings(db: Session) -> AdminSystemSettingsRead:
    row = _get_row(db)
    return AdminSystemSettingsRead(
        email=_email_read(_effective_email_config(row)),
        global_variables=_global_read(_effective_global_config(row)),
        database=_database_read(_effective_database_config(row)),
        menu=_effective_menu_config(row),
        updated_at=row.updated_at if row is not None else None,
        updated_by=row.updated_by if row is not None else None,
    )


def load_stored_runtime_settings(db: Session) -> None:
    row = _get_row(db)
    if row is None:
        return
    if isinstance(row.email_config, dict) and row.email_config:
        try:
            apply_email_settings({**_email_config_from_runtime(), **row.email_config})
        except Exception:
            logger.exception("No se pudo aplicar la configuración de correo guardada")
    if isinstance(row.global_config, dict) and row.global_config:
        try:
            apply_global_config(row.global_config)
        except Exception:
            logger.exception("No se pudo aplicar la configuración global guardada")
