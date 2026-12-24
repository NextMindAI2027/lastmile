"""Creación y consulta de alarmas operativas del proceso de envío."""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import inspect, select
from sqlalchemy.orm import Session

from app.alarms.models import SystemAlarm

logger = logging.getLogger(__name__)

ALARM_PRIORITY_URGENT = "Urgente"
ALARM_PRIORITY_HIGH = "Alta"
ALARM_PRIORITY_MEDIUM = "Media"
ALARM_PRIORITY_LOW = "Baja"

ALARM_TYPE_RECIPIENT_OUTSIDE_ZONE = "recipient_outside_geolocation_zone"
ALARM_TYPE_DELIVERY_OUTSIDE_GEOFENCE = "delivery_outside_geofence"


def _alarms_table_available(db: Session) -> bool:
    try:
        return inspect(db.connection()).has_table("system_alarms")
    except Exception:
        return False


def create_system_alarm(
    db: Session,
    *,
    priority: str,
    alarm_type: str,
    title: str,
    description: str,
    shipment_id: UUID | None = None,
    details: dict[str, Any] | None = None,
    created_at: datetime | None = None,
    commit: bool = False,
) -> SystemAlarm | None:
    """Registra una alarma. Si la tabla aún no existe, no interrumpe el flujo."""
    if not _alarms_table_available(db):
        return None
    alarm = SystemAlarm(
        id=uuid4(),
        priority=priority,
        alarm_type=alarm_type,
        title=title[:200],
        description=description,
        shipment_id=shipment_id,
        details=details or {},
        created_at=created_at or datetime.now(UTC),
    )
    try:
        db.add(alarm)
        if commit:
            db.commit()
    except Exception:
        if commit:
            db.rollback()
        logger.exception("No fue posible registrar la alarma del sistema")
        return None
    return alarm


def list_system_alarms(db: Session, *, limit: int = 100) -> list[SystemAlarm]:
    if not _alarms_table_available(db):
        return []
    return list(
        db.scalars(
            select(SystemAlarm)
            .order_by(SystemAlarm.created_at.desc())
            .limit(max(1, min(int(limit), 300)))
        ).all()
    )
