from __future__ import annotations

import hashlib
import logging
from datetime import UTC, datetime, timedelta
from pathlib import Path
from urllib.parse import quote
from uuid import uuid4

from app.core.timezone import to_local
from app.auth.models import AppUser
from app.auth.security import (
    EMAIL_VERIFICATION_TTL_SECONDS,
    PASSWORD_RESET_TTL_SECONDS,
    create_email_verification_token,
    create_registration_cancellation_token,
    normalize_role,
)
from app.core.config import settings
from app.email.service import send_email

logger = logging.getLogger(__name__)

TEMPLATE_PATH = Path(__file__).resolve().parents[1] / "email" / "templates" / "doble_optin.html"
PASSWORD_RESET_TEMPLATE_PATH = (
    Path(__file__).resolve().parents[1] / "email" / "templates" / "reset_password.html"
)


def _format_datetime(value: datetime) -> str:
    return to_local(value).strftime("%d/%m/%Y %H:%M")


def _build_action_url(base_url: str, path: str, token: str) -> str:
    return f"{base_url}{settings.api_v1_prefix}/auth/{path}?token={quote(token, safe='')}"


def send_registration_confirmation_email(user: AppUser) -> None:
    now = datetime.now(UTC)
    expires_at = now + timedelta(seconds=EMAIL_VERIFICATION_TTL_SECONDS)
    verification_token = create_email_verification_token(user)
    cancellation_token = create_registration_cancellation_token(user)
    base_url = settings.frontend_base_url
    confirmation_url = _build_action_url(base_url, "confirm-email", verification_token)
    cancellation_url = _build_action_url(base_url, "cancel-registration", cancellation_token)
    template = TEMPLATE_PATH.read_text(encoding="utf-8")

    context = {
        "URL_LOGO": f"{base_url}/logo-envio-facil-email.png",
        "NOMBRE_USUARIO": user.name,
        "EMAIL_USUARIO": user.email,
        "ROL_USUARIO": normalize_role(user.role),
        "FECHA_REGISTRO": _format_datetime(user.created_at or now),
        "FECHA_EXPIRACION": _format_datetime(expires_at),
        "URL_CONFIRMACION": confirmation_url,
        "URL_CANCELAR_REGISTRO": cancellation_url,
        "URL_FACEBOOK": "https://www.facebook.com",
        "URL_TWITTER": "https://twitter.com",
        "URL_INSTAGRAM": "https://www.instagram.com",
        "DIRECCION_EMPRESA": "",
        "URL_BAJA": cancellation_url,
        "URL_PRIVACIDAD": f"{base_url}/registro",
        "URL_TERMINOS": f"{base_url}/registro",
        "TRACKING_ID": str(uuid4()),
        "TOKEN_HASH": hashlib.sha256(verification_token.encode("utf-8")).hexdigest()[:16],
    }

    send_email(
        to=user.email,
        subject="Confirma tu registro en Envío Fácil",
        template=template,
        context=context,
    )


def send_password_reset_email(user: AppUser, token: str) -> None:
    now = datetime.now(UTC)
    expires_at = now + timedelta(seconds=PASSWORD_RESET_TTL_SECONDS)
    base_url = settings.frontend_base_url
    reset_url = (
        f"{base_url}/recuperar-password?token={quote(token, safe='')}"
    )
    template = PASSWORD_RESET_TEMPLATE_PATH.read_text(encoding="utf-8")
    context = {
        "URL_LOGO": f"{base_url}/logo-envio-facil-email.png",
        "NOMBRE_USUARIO": user.name,
        "EMAIL_USUARIO": user.email,
        "URL_RESTABLECER": reset_url,
        "FECHA_EXPIRACION": _format_datetime(expires_at),
        "TRACKING_ID": str(uuid4()),
    }
    send_email(
        to=user.email,
        subject="Restablece tu contraseña - Envío Fácil",
        template=template,
        context=context,
    )
