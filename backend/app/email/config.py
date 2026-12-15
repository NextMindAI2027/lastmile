from collections.abc import Mapping
from pathlib import Path
from typing import Any

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class EmailSettings(BaseSettings):
    enabled: bool = False
    smtp_host: str = ""
    smtp_port: int = Field(default=587, ge=1, le=65535)
    smtp_username: str = ""
    smtp_password: SecretStr = SecretStr("")
    smtp_use_starttls: bool = True
    smtp_use_ssl: bool = False
    smtp_timeout_seconds: float = Field(default=10.0, gt=0, le=120)
    from_address: str = ""
    from_name: str = "Envío Fácil"

    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        env_prefix="EMAIL_",
        extra="ignore",
    )

    @model_validator(mode="after")
    def validate_configuration(self) -> "EmailSettings":
        if self.smtp_use_ssl and self.smtp_use_starttls:
            raise ValueError(
                "EMAIL_SMTP_USE_SSL y EMAIL_SMTP_USE_STARTTLS no pueden estar activos a la vez"
            )
        if self.enabled and not self.smtp_host.strip():
            raise ValueError(
                "EMAIL_SMTP_HOST es obligatorio cuando el servicio de email está habilitado"
            )
        if self.enabled and "@" not in self.from_address:
            raise ValueError(
                "EMAIL_FROM_ADDRESS debe ser una dirección válida "
                "cuando el servicio está habilitado"
            )
        if bool(self.smtp_username.strip()) != bool(self.smtp_password.get_secret_value()):
            raise ValueError("EMAIL_SMTP_USERNAME y EMAIL_SMTP_PASSWORD deben configurarse juntos")
        return self


email_settings = EmailSettings()


def apply_email_settings(values: Mapping[str, Any]) -> EmailSettings:
    """Valida y aplica en caliente una configuración de correo."""
    validated = EmailSettings(**dict(values))
    for field_name in EmailSettings.model_fields:
        setattr(email_settings, field_name, getattr(validated, field_name))
    return email_settings
