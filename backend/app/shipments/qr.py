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


def ensure_qr_fresh_if_present(
    generated_at: datetime | None,
    *,
    label: str = "QR",
    now: datetime | None = None,
) -> None:
    if generated_at is not None:
        ensure_qr_fresh(generated_at, label=label, now=now)
