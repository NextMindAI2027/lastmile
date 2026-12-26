from pathlib import Path
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import AliasChoices, Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
DEFAULT_AUTH_SECRET = "development-only-change-this-secret-now"


class Settings(BaseSettings):
    env: Literal["development", "staging", "production"] = "development"
    app_name: str = "Envío Fácil API"
    api_v1_prefix: str = "/api/v1"
    database_url: str = "sqlite:///./entrega_chain.db"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    frontend_url: str = ""
    auth_secret: str = Field(default=DEFAULT_AUTH_SECRET, min_length=32)
    admin_email: str = ""
    admin_password: str = ""
    events_service_token: str = ""
    events_service_actor_id: str = "internal-service"
    events_rate_limit_requests: int = Field(default=120, ge=1)
    events_rate_limit_window_seconds: int = Field(default=60, ge=1)
    auth_rate_limit_requests: int = Field(default=10, ge=1)
    auth_rate_limit_window_seconds: int = Field(default=60, ge=1)
    rate_limit_redis_url: str = ""
    audit_log_path: str = "logs/audit-events.log"
    expiry_check_interval_seconds: int = Field(default=300, ge=30)
    storage_root: str = ""
    documents_dir: str = "assets/documents"
    user_photos_dir: str = "assets/usersPictures"
    blockchain_on: int = Field(default=1, ge=0, le=1)
    is_doble_opt_in: bool = True
    is_transition_emails: bool = True
    is_guest: bool = False
    validate_delivery_location: bool = False
    timezone: str = Field(
        default="America/Bogota",
        validation_alias=AliasChoices("TIMEZONE", "TZ"),
    )

    @field_validator("timezone")
    @classmethod
    def validate_timezone(cls, value: str) -> str:
        cleaned = value.strip() or "America/Bogota"
        try:
            ZoneInfo(cleaned)
        except (ZoneInfoNotFoundError, ValueError) as exc:
            raise ValueError(f"Zona horaria inválida: {cleaned}") from exc
        return cleaned

    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @model_validator(mode="after")
    def validate_production_security(self) -> "Settings":
        if self.env in {"staging", "production"} and self.auth_secret == DEFAULT_AUTH_SECRET:
            raise ValueError(
                "AUTH_SECRET debe configurarse con un valor propio y seguro en staging/production"
            )
        return self

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def frontend_base_url(self) -> str:
        if self.frontend_url.strip():
            return self.frontend_url.strip().rstrip("/")
        origins = self.allowed_origins
        return origins[0].rstrip("/") if origins else "http://localhost:5173"

    @property
    def is_production(self) -> bool:
        return self.env == "production"

    @property
    def storage_root_path(self) -> Path:
        if not self.storage_root:
            return BACKEND_DIR.parent
        path = Path(self.storage_root)
        return path if path.is_absolute() else (BACKEND_DIR.parent / path).resolve()

    @property
    def documents_path(self) -> Path:
        path = Path(self.documents_dir)
        return path if path.is_absolute() else (self.storage_root_path / path).resolve()

    @property
    def user_photos_path(self) -> Path:
        path = Path(self.user_photos_dir)
        return path if path.is_absolute() else (self.storage_root_path / path).resolve()


settings = Settings()
