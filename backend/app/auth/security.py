import base64
import hashlib
import hmac
import json
import secrets
import time
from collections.abc import Iterable
from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.models import AppUser
from app.auth.schemas import AuthenticatedUser
from app.core.config import settings
from app.db.session import get_db

TOKEN_TTL_SECONDS = int(timedelta(hours=8).total_seconds())
PROFILE_SELECTION_TTL_SECONDS = int(timedelta(minutes=5).total_seconds())
EMAIL_VERIFICATION_TTL_SECONDS = int(timedelta(hours=24).total_seconds())
PASSWORD_RESET_TTL_SECONDS = int(timedelta(hours=1).total_seconds())
EMAIL_NOT_VERIFIED_MESSAGE = (
    "El corre electrónico registrado, no esta validado, "
    "verifique su correo electrónico para confirmar"
)
bearer_scheme = HTTPBearer(auto_error=False)
DB_ROLE_TO_PROFILE = {"admin": "administrador", "destinatario": "receptor"}
PROFILE_ROLES = ("remitente", "transportista", "receptor", "administrador")
PASSWORD_ITERATIONS = 1_200_000


def normalize_role(database_role: str) -> str:
    return DB_ROLE_TO_PROFILE.get(database_role, database_role)


def verify_password(password: str, encoded: str) -> bool:
    try:
        algorithm, iterations_text, salt, encoded_digest = encoded.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        expected = base64.b64decode(encoded_digest, validate=True)
        actual = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), salt.encode("utf-8"), int(iterations_text), dklen=len(expected)
        )
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def hash_password(password: str) -> str:
    salt = secrets.token_urlsafe(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), PASSWORD_ITERATIONS)
    encoded_digest = base64.b64encode(digest).decode("ascii")
    return f"pbkdf2_sha256${PASSWORD_ITERATIONS}${salt}${encoded_digest}"


def _b64url(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")


def _encode_token(payload: dict) -> str:
    header = _b64url(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode("utf-8"))
    encoded_payload = _b64url(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header}.{encoded_payload}"
    signature = hmac.new(
        settings.auth_secret.encode("utf-8"), signing_input.encode("ascii"), hashlib.sha256
    ).digest()
    return f"{signing_input}.{_b64url(signature)}"


def revoke_user_sessions(user: AppUser) -> int:
    """Incrementa la versión de sesión e invalida todos los tokens emitidos."""
    user.token_version = int(getattr(user, "token_version", 0) or 0) + 1
    return user.token_version


def create_access_token(user: AppUser, active_role: str | None = None) -> str:
    now = int(time.time())
    admin = normalize_role(user.role) == "administrador"
    return _encode_token(
        {
            "sub": str(user.id),
            "role": normalize_role(active_role or user.role),
            "is_admin": admin,
            "ver": int(getattr(user, "token_version", 0) or 0),
            "purpose": "access",
            "iat": now,
            "exp": now + TOKEN_TTL_SECONDS,
        }
    )


def create_profile_selection_token(email: str, profile_ids: list[str]) -> str:
    now = int(time.time())
    return _encode_token(
        {
            "sub": "profile-selection",
            "purpose": "profile_selection",
            "email": email.strip().lower(),
            "subs": [str(profile_id) for profile_id in profile_ids],
            "iat": now,
            "exp": now + PROFILE_SELECTION_TTL_SECONDS,
        }
    )


def _create_email_action_token(user: AppUser, purpose: str) -> str:
    now = int(time.time())
    return _encode_token(
        {
            "sub": str(user.id),
            "email": user.email.strip().lower(),
            "purpose": purpose,
            "iat": now,
            "exp": now + EMAIL_VERIFICATION_TTL_SECONDS,
        }
    )


def password_reset_fingerprint(password_hashes: Iterable[str]) -> str:
    joined = "|".join(sorted(value for value in password_hashes if value))
    return hashlib.sha256(joined.encode("utf-8")).hexdigest()[:32]


def create_password_reset_token(email: str, fingerprint: str) -> str:
    now = int(time.time())
    return _encode_token(
        {
            "sub": "password-reset",
            "purpose": "password_reset",
            "email": email.strip().lower(),
            "fp": fingerprint,
            "iat": now,
            "exp": now + PASSWORD_RESET_TTL_SECONDS,
        }
    )


def decode_password_reset_token(token: str) -> tuple[str, str]:
    claims = _decode_token(token, "password_reset")
    email = str(claims.get("email") or "").strip().lower()
    fingerprint = str(claims.get("fp") or "").strip()
    if not email or not fingerprint:
        raise HTTPException(status_code=400, detail="El enlace de restablecimiento no es válido")
    return email, fingerprint


def create_email_verification_token(user: AppUser) -> str:
    return _create_email_action_token(user, "email_verification")


def create_registration_cancellation_token(user: AppUser) -> str:
    return _create_email_action_token(user, "registration_cancellation")


def _decode_email_action_token(token: str, purpose: str) -> tuple[str, str]:
    claims = _decode_token(token, purpose)
    user_id = str(claims.get("sub") or "").strip()
    email = str(claims.get("email") or "").strip().lower()
    if not user_id or not email:
        raise HTTPException(status_code=401, detail="Enlace inválido")
    return user_id, email


def decode_email_verification_token(token: str) -> tuple[str, str]:
    return _decode_email_action_token(token, "email_verification")


def decode_registration_cancellation_token(token: str) -> tuple[str, str]:
    return _decode_email_action_token(token, "registration_cancellation")


def _decode_token(token: str, expected_purpose: str) -> dict:
    try:
        header_part, payload_part, signature_part = token.split(".")
        header = json.loads(base64.urlsafe_b64decode(header_part + "=" * (-len(header_part) % 4)))
        if header != {"alg": "HS256", "typ": "JWT"}:
            raise ValueError("algoritmo JWT no permitido")
        signing_input = f"{header_part}.{payload_part}"
        signature = base64.urlsafe_b64decode(signature_part + "=" * (-len(signature_part) % 4))
        expected = hmac.new(
            settings.auth_secret.encode("utf-8"), signing_input.encode("ascii"), hashlib.sha256
        ).digest()
        if not hmac.compare_digest(signature, expected):
            raise ValueError("firma inválida")
        payload = base64.urlsafe_b64decode(payload_part + "=" * (-len(payload_part) % 4))
        claims = json.loads(payload)
        if int(claims["exp"]) <= int(time.time()):
            raise ValueError("token vencido")
        if claims.get("purpose", "access") != expected_purpose:
            raise ValueError("propósito de token inválido")
        return claims
    except (ValueError, KeyError, TypeError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sesión inválida o vencida",
                            headers={"WWW-Authenticate": "Bearer"}) from exc


def decode_profile_selection_token(token: str) -> tuple[str, list[str]]:
    claims = _decode_token(token, "profile_selection")
    email = str(claims["email"])
    user_ids = [str(user_id) for user_id in claims["subs"]]
    if not email or not user_ids:
        raise HTTPException(status_code=401, detail="Selección de perfil inválida")
    return email, user_ids


def _decode_access_token(token: str) -> dict:
    claims = _decode_token(token, "access")
    return claims


def get_access_token_subject(token: str) -> str | None:
    """Devuelve el sujeto del token solo si la firma y vigencia son válidas."""
    try:
        claims = _decode_access_token(token)
    except HTTPException:
        return None
    subject = str(claims.get("sub") or "").strip()
    return subject or None


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> AuthenticatedUser:
    if credentials is None:
        raise HTTPException(status_code=401, detail="Autenticación requerida", headers={"WWW-Authenticate": "Bearer"})
    claims = _decode_access_token(credentials.credentials)
    token_version = claims.get("ver")
    if not isinstance(token_version, int) or isinstance(token_version, bool):
        raise HTTPException(status_code=401, detail="Sesión inválida o vencida",
                            headers={"WWW-Authenticate": "Bearer"})

    user_id = str(claims["sub"])
    try:
        user_uuid = UUID(user_id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida",
                            headers={"WWW-Authenticate": "Bearer"}) from exc
    user = db.scalar(select(AppUser).where(AppUser.id == user_uuid, AppUser.is_active.is_(True)))
    if user is None:
        raise HTTPException(status_code=401, detail="Usuario inactivo o inexistente",
                            headers={"WWW-Authenticate": "Bearer"})
    if (
        settings.is_doble_opt_in
        and not bool(getattr(user, "is_verified", True))
        and normalize_role(user.role) != "administrador"
    ):
        raise HTTPException(status_code=403, detail=EMAIL_NOT_VERIFIED_MESSAGE)
    if token_version != int(getattr(user, "token_version", 0) or 0):
        raise HTTPException(status_code=401, detail="Sesión revocada. Inicia sesión de nuevo.",
                            headers={"WWW-Authenticate": "Bearer"})

    database_role = normalize_role(user.role)
    token_role = claims.get("role")
    if not isinstance(token_role, str):
        raise HTTPException(status_code=401, detail="Sesión inválida",
                            headers={"WWW-Authenticate": "Bearer"})
    if database_role == "administrador":
        if token_role not in PROFILE_ROLES:
            raise HTTPException(status_code=401, detail="Sesión inválida",
                                headers={"WWW-Authenticate": "Bearer"})
        active_role = token_role
    else:
        if token_role != database_role:
            raise HTTPException(status_code=401, detail="Sesión inválida",
                                headers={"WWW-Authenticate": "Bearer"})
        active_role = database_role

    account_type_id = user.account_type_id or 1
    account_type = user.account_type_record.name if user.account_type_record else "Freemium"
    is_admin = database_role == "administrador"
    return AuthenticatedUser(
        id=str(user.id),
        email=user.email,
        name=user.name,
        role=active_role,
        is_admin=is_admin,
        usage_type=user.usage_type,
        account_type_id=account_type_id,
        account_type=account_type,
        is_verified=bool(getattr(user, "is_verified", True)),
        requires_email_validation=settings.is_doble_opt_in and not is_admin,
    )
