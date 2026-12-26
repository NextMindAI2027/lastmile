from datetime import datetime
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, Field, field_validator

DatabaseSslMode = Literal["disable", "prefer", "require", "verify-ca", "verify-full"]

MenuOptionKey = Literal["single_package", "multi_package", "cargo_single", "cargo_multiple"]
MenuRoleKey = Literal["remitente", "transportista", "receptor"]
MenuAccountKey = Literal["freemium", "premium"]
MenuUsageKey = Literal["personal", "empresarial"]


class MenuUsageConfig(BaseModel):
    personal: bool
    empresarial: bool


class MenuAccountConfig(BaseModel):
    freemium: MenuUsageConfig
    premium: MenuUsageConfig


class MenuRoleConfig(BaseModel):
    remitente: MenuAccountConfig
    transportista: MenuAccountConfig
    receptor: MenuAccountConfig


class MenuConfig(BaseModel):
    single_package: MenuRoleConfig
    multi_package: MenuRoleConfig
    cargo_single: MenuRoleConfig
    cargo_multiple: MenuRoleConfig


class MenuOptionsRead(BaseModel):
    single_package: bool
    multi_package: bool
    cargo_single: bool
    cargo_multiple: bool


class EmailConfigRead(BaseModel):
    enabled: bool
    is_transition_emails: bool
    smtp_host: str
    smtp_port: int
    smtp_username: str
    smtp_use_starttls: bool
    smtp_use_ssl: bool
    smtp_timeout_seconds: float
    from_address: str
    from_name: str
    smtp_password_configured: bool


class EmailConfigUpdate(BaseModel):
    enabled: bool | None = None
    is_transition_emails: bool | None = None
    smtp_host: str | None = Field(default=None, max_length=255)
    smtp_port: int | None = Field(default=None, ge=1, le=65535)
    smtp_username: str | None = Field(default=None, max_length=254)
    smtp_password: str | None = Field(default=None, max_length=1024)
    clear_password: bool = False
    smtp_use_starttls: bool | None = None
    smtp_use_ssl: bool | None = None
    smtp_timeout_seconds: float | None = Field(default=None, gt=0, le=120)
    from_address: str | None = Field(default=None, max_length=254)
    from_name: str | None = Field(default=None, max_length=160)


class GlobalSettingsRead(BaseModel):
    is_doble_opt_in: bool
    is_transition_emails: bool
    is_guest: bool
    blockchain_on: bool
    validate_delivery_location: bool
    frontend_url: str
    timezone: str


class GlobalSettingsUpdate(BaseModel):
    is_doble_opt_in: bool | None = None
    is_transition_emails: bool | None = None
    is_guest: bool | None = None
    blockchain_on: bool | None = None
    validate_delivery_location: bool | None = None
    frontend_url: str | None = Field(default=None, max_length=255)
    timezone: str | None = Field(default=None, max_length=80)

    @field_validator("frontend_url")
    @classmethod
    def validate_frontend_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().rstrip("/")
        if cleaned and not cleaned.startswith(("http://", "https://")):
            raise ValueError("La URL del frontend debe iniciar con http:// o https://")
        return cleaned

    @field_validator("timezone")
    @classmethod
    def validate_timezone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("La zona horaria es obligatoria")
        try:
            ZoneInfo(cleaned)
        except (ZoneInfoNotFoundError, ValueError) as exc:
            raise ValueError(f"Zona horaria inválida: {cleaned}") from exc
        return cleaned


class DatabaseConfigRead(BaseModel):
    host: str
    port: int
    database: str
    username: str
    ssl_mode: DatabaseSslMode
    password_configured: bool
    database_url: str


class DatabaseConfigUpdate(BaseModel):
    host: str | None = Field(default=None, max_length=255)
    port: int | None = Field(default=None, ge=1, le=65535)
    database: str | None = Field(default=None, max_length=128)
    username: str | None = Field(default=None, max_length=128)
    password: str | None = Field(default=None, max_length=1024)
    clear_password: bool = False
    ssl_mode: DatabaseSslMode | None = None


class DatabaseTestResult(BaseModel):
    ok: bool
    message: str


class AdminSystemSettingsRead(BaseModel):
    email: EmailConfigRead
    global_variables: GlobalSettingsRead
    database: DatabaseConfigRead
    menu: MenuConfig
    updated_at: datetime | None = None
    updated_by: str | None = None
