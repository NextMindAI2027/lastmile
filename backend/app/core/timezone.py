from datetime import date, datetime, time, timezone
from zoneinfo import ZoneInfo

from app.core.config import settings

DEFAULT_TIMEZONE = "America/Bogota"


def get_timezone() -> ZoneInfo:
    try:
        return ZoneInfo(settings.timezone)
    except Exception:
        return ZoneInfo(DEFAULT_TIMEZONE)


def to_local(value: datetime) -> datetime:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(get_timezone())


def local_now() -> datetime:
    return datetime.now(get_timezone())


def local_today() -> date:
    return local_now().date()


def local_day_start(day: date) -> datetime:
    return datetime.combine(day, time.min, tzinfo=get_timezone())
