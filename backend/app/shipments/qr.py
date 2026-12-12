import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

QR_TTL_SECONDS = 15 * 60


def _aware(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def qr_expired(generated_at: datetime | None, *, now: datetime | None = None) -> bool:
    if generated_at is None:
        return True
    reference = now or datetime.now(timezone.utc)
    return _aware(reference) - _aware(generated_at) > timedelta(seconds=QR_TTL_SECONDS)


def ensure_qr_fresh(
    generated_at: datetime | None,
    *,
    label: str = "QR",
    now: datetime | None = None,
) -> None:
    if generated_at is None:
        raise HTTPException(
            status_code=409,
            detail=f"{label} no ha sido generado",
        )
    if qr_expired(generated_at, now=now):
        raise HTTPException(
            status_code=409,
            detail=f"{label} expiró después de 15 minutos; genera uno nuevo",
        )


def issue_qr_token(*, now: datetime | None = None) -> tuple[str, str, datetime, datetime]:
    """Genera un token opaco y su hash para validación en servidor."""
    issued_at = now or datetime.now(timezone.utc)
    expires_at = issued_at + timedelta(seconds=QR_TTL_SECONDS)
    token = secrets.token_urlsafe(32)
    return token, qr_token_hash(token), issued_at, expires_at


def qr_token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def ensure_qr_token(
    *,
    token: str | None,
    stored_hash: str | None,
    expires_at: datetime | None,
    used_at: datetime | None,
    label: str = "QR",
    now: datetime | None = None,
) -> None:
    if not token or not stored_hash:
        raise HTTPException(status_code=409, detail=f"{label} no ha sido emitido")
    if used_at is not None:
        raise HTTPException(status_code=409, detail=f"{label} ya fue utilizado")
    reference = now or datetime.now(timezone.utc)
    if expires_at is None or _aware(expires_at) <= _aware(reference):
        raise HTTPException(
            status_code=409,
            detail=f"{label} expiró después de 15 minutos; genera uno nuevo",
        )
    if not hmac.compare_digest(stored_hash, qr_token_hash(token)):
        raise HTTPException(status_code=409, detail=f"{label} no es válido")
