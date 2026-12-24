"""Catálogo y preferencias de notificaciones del proceso de envío."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import inspect, select
from sqlalchemy.orm import Session

from app.notifications.models import NotificationType, UserNotificationSetting

SHIPMENT_CREATED = "shipment_created"
SHIPMENT_PUBLISHED = "shipment_published"
SHIPMENT_BID_RECEIVED = "shipment_bid_received"
SHIPMENT_ASSIGNED = "shipment_assigned"
SHIPMENT_PICKUP_PENDING = "shipment_pickup_pending"
SHIPMENT_IN_TRANSIT = "shipment_in_transit"
SHIPMENT_DELIVERED = "shipment_delivered"
SHIPMENT_INCIDENT = "shipment_incident"
SHIPMENT_RETURN = "shipment_return"
SHIPMENT_CANCELLED = "shipment_cancelled"
SHIPMENT_STATUS_OTHER = "shipment_status_other"
INCIDENT_SUPPORT_REQUEST = "incident_support_request"


class NotificationPreferenceNotFoundError(Exception):
    pass


@dataclass(frozen=True, slots=True)
class NotificationPreferenceData:
    code: str
    name: str
    description: str
    category: str
    in_app_enabled: bool
    email_enabled: bool
    enabled: bool
    updated_at: datetime | None = None


def _table_exists(db: Session, table_name: str) -> bool:
    try:
        connection = db.connection()
        return inspect(connection).has_table(table_name)
    except Exception:
        return False


def _to_preference_data(
    notification_type: NotificationType,
    setting: UserNotificationSetting | None,
) -> NotificationPreferenceData:
    enabled = (
        bool(setting.enabled)
        if setting is not None
        else bool(notification_type.default_enabled)
    )
    return NotificationPreferenceData(
        code=notification_type.code,
        name=notification_type.name,
        description=notification_type.description or "",
        category=notification_type.category or "envíos",
        in_app_enabled=bool(notification_type.in_app_enabled),
        email_enabled=bool(notification_type.email_enabled),
        enabled=enabled,
        updated_at=setting.updated_at if setting is not None else None,
    )


def is_notification_enabled(db: Session, user_id: UUID | str | None, code: str) -> bool:
    """Indica si el usuario tiene activada una notificación; por defecto está activa."""
    if user_id is None:
        return True
    try:
        user_uuid = user_id if isinstance(user_id, UUID) else UUID(str(user_id))
    except (ValueError, TypeError, AttributeError):
        return True
    if not _table_exists(db, "user_notification_settings"):
        return True
    try:
        with db.begin_nested():
            value = db.scalar(
                select(UserNotificationSetting.enabled).where(
                    UserNotificationSetting.user_id == user_uuid,
                    UserNotificationSetting.notification_code == code,
                )
            )
    except Exception:
        return True
    return True if value is None else bool(value)


def get_user_preference_map(db: Session, user_id: UUID | str) -> dict[str, bool]:
    """Devuelve el estado de las notificaciones del usuario; vacío si no hay tabla."""
    if not _table_exists(db, "user_notification_settings"):
        return {}
    try:
        user_uuid = user_id if isinstance(user_id, UUID) else UUID(str(user_id))
    except (ValueError, TypeError, AttributeError):
        return {}
    try:
        with db.begin_nested():
            values: dict[str, bool] = {}
            if _table_exists(db, "notification_types"):
                values.update(
                    {
                        code: bool(default_enabled)
                        for code, default_enabled in db.execute(
                            select(NotificationType.code, NotificationType.default_enabled)
                        ).all()
                    }
                )
            values.update(
                {
                    code: bool(enabled)
                    for code, enabled in db.execute(
                        select(
                            UserNotificationSetting.notification_code,
                            UserNotificationSetting.enabled,
                        ).where(UserNotificationSetting.user_id == user_uuid)
                    ).all()
                }
            )
            return values
    except Exception:
        return {}


def list_notification_preferences(
    db: Session,
    user_id: UUID,
) -> list[NotificationPreferenceData]:
    types = list(
        db.scalars(
            select(NotificationType).order_by(
                NotificationType.sort_order.asc(),
                NotificationType.name.asc(),
            )
        ).all()
    )
    settings = {
        setting.notification_code: setting
        for setting in db.scalars(
            select(UserNotificationSetting).where(
                UserNotificationSetting.user_id == user_id
            )
        ).all()
    }
    return [_to_preference_data(item, settings.get(item.code)) for item in types]


def get_notification_preference(
    db: Session,
    user_id: UUID,
    code: str,
) -> NotificationPreferenceData:
    notification_type = db.get(NotificationType, code)
    if notification_type is None:
        raise NotificationPreferenceNotFoundError(code)
    setting = db.scalar(
        select(UserNotificationSetting).where(
            UserNotificationSetting.user_id == user_id,
            UserNotificationSetting.notification_code == code,
        )
    )
    return _to_preference_data(notification_type, setting)


def update_notification_preference(
    db: Session,
    user_id: UUID,
    code: str,
    enabled: bool,
    *,
    now: datetime | None = None,
) -> NotificationPreferenceData:
    notification_type = db.get(NotificationType, code)
    if notification_type is None:
        raise NotificationPreferenceNotFoundError(code)
    setting = db.scalar(
        select(UserNotificationSetting).where(
            UserNotificationSetting.user_id == user_id,
            UserNotificationSetting.notification_code == code,
        )
    )
    moment = now or datetime.now(UTC)
    if setting is None:
        setting = UserNotificationSetting(
            user_id=user_id,
            notification_code=code,
            enabled=enabled,
            updated_at=moment,
        )
        db.add(setting)
    else:
        setting.enabled = enabled
        setting.updated_at = moment
    db.flush()
    return _to_preference_data(notification_type, setting)


def update_notification_preferences(
    db: Session,
    user_id: UUID,
    updates: list[tuple[str, bool]],
    *,
    now: datetime | None = None,
) -> list[NotificationPreferenceData]:
    if not updates:
        return list_notification_preferences(db, user_id)
    codes = {code for code, _ in updates}
    types = {
        item.code: item
        for item in db.scalars(
            select(NotificationType).where(NotificationType.code.in_(codes))
        ).all()
    }
    missing = sorted(codes - set(types))
    if missing:
        raise NotificationPreferenceNotFoundError(missing[0])
    settings = {
        setting.notification_code: setting
        for setting in db.scalars(
            select(UserNotificationSetting).where(
                UserNotificationSetting.user_id == user_id,
                UserNotificationSetting.notification_code.in_(codes),
            )
        ).all()
    }
    moment = now or datetime.now(UTC)
    for code, enabled in updates:
        setting = settings.get(code)
        if setting is None:
            db.add(
                UserNotificationSetting(
                    user_id=user_id,
                    notification_code=code,
                    enabled=enabled,
                    updated_at=moment,
                )
            )
        else:
            setting.enabled = enabled
            setting.updated_at = moment
    db.flush()
    return list_notification_preferences(db, user_id)
