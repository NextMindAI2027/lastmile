"""Cálculo de intervalos de tiempo entre transiciones de un envío."""

from __future__ import annotations

from datetime import datetime, timedelta
import re
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.shipments.models import CarrierDeliveryDelay, ShipmentRecord, ShipmentStatusHistory


def _seconds_between(start: datetime, end: datetime) -> int:
    return max(0, int((end - start).total_seconds()))


def elapsed_since_previous_transition(
    db: Session,
    shipment: ShipmentRecord,
    occurred_at: datetime,
) -> int:
    """Segundos desde la transición anterior; para la primera, desde la creación."""
    previous_at = db.scalar(
        select(ShipmentStatusHistory.occurred_at)
        .where(ShipmentStatusHistory.shipment_id == shipment.id)
        .order_by(
            ShipmentStatusHistory.occurred_at.desc(),
            ShipmentStatusHistory.id.desc(),
        )
        .limit(1)
    )
    return _seconds_between(previous_at or shipment.created_at, occurred_at)


def pickup_to_delivery_seconds(
    db: Session,
    shipment: ShipmentRecord,
    delivered_at: datetime,
) -> int | None:
    """Segundos entre la recogida real y la entrega; None si no hubo recogida."""
    pickup_at = shipment.hora_recogida_real
    if pickup_at is None:
        pickup_at = db.scalar(
            select(ShipmentStatusHistory.occurred_at)
            .where(
                ShipmentStatusHistory.shipment_id == shipment.id,
                ShipmentStatusHistory.to_status == "EN_TRANSITO",
            )
            .order_by(
                ShipmentStatusHistory.occurred_at.asc(),
                ShipmentStatusHistory.id.asc(),
            )
            .limit(1)
        )
    if pickup_at is None:
        return None
    return _seconds_between(pickup_at, delivered_at)


def delivery_delay_seconds(
    desired_delivery_at: datetime | None,
    actual_delivery_at: datetime | None,
) -> int | None:
    """Segundos de retraso cuando la entrega supera la fecha deseada."""
    if desired_delivery_at is None or actual_delivery_at is None:
        return None
    delay = int((actual_delivery_at - desired_delivery_at).total_seconds())
    return delay if delay > 0 else None


def split_delay(seconds: int) -> tuple[int, int, int]:
    """Convierte segundos en (días, horas, minutos)."""
    remaining = max(0, int(seconds))
    days, remaining = divmod(remaining, 86400)
    hours, remaining = divmod(remaining, 3600)
    minutes = remaining // 60
    return days, hours, minutes


def parse_estimated_duration_seconds(value: str | None) -> int | None:
    """Convierte una estimación como '1 día 2 horas 30 minutos' a segundos."""
    if not value:
        return None
    text = str(value).strip().lower()
    if not text:
        return None
    days_match = re.search(r"(\d+)\s*d[ií]as?", text)
    hours_match = re.search(r"(\d+)\s*horas?", text)
    minutes_match = re.search(r"(\d+)\s*minutos?", text)
    if days_match or hours_match or minutes_match:
        total = (
            int(days_match.group(1) if days_match else 0) * 86400
            + int(hours_match.group(1) if hours_match else 0) * 3600
            + int(minutes_match.group(1) if minutes_match else 0) * 60
        )
        return total or None
    numeric = re.sub(r"[^\d.]", "", text.replace(",", "."))
    try:
        hours = float(numeric)
    except ValueError:
        return None
    return int(round(hours * 3600)) if hours > 0 else None


def calculate_route_estimate(
    pickup_at: datetime,
    tiempo_entrega: str | None,
) -> tuple[int | None, datetime | None]:
    """Calcula duración y llegada estimada a partir del tiempo de la puja."""
    estimated_seconds = parse_estimated_duration_seconds(tiempo_entrega)
    if estimated_seconds is None:
        return None, None
    return estimated_seconds, pickup_at + timedelta(seconds=estimated_seconds)


def record_carrier_delivery_delay(
    db: Session,
    shipment: ShipmentRecord,
    delivered_at: datetime,
) -> CarrierDeliveryDelay | None:
    """Guarda o actualiza el registro de retraso del transportador."""
    delay = delivery_delay_seconds(shipment.hora_entrega_sugerida, delivered_at)
    if delay is None:
        return None

    days, hours, minutes = split_delay(delay)
    record = db.scalar(
        select(CarrierDeliveryDelay).where(CarrierDeliveryDelay.shipment_id == shipment.id)
    )
    if record is None:
        record = CarrierDeliveryDelay(
            id=uuid4(),
            shipment_id=shipment.id,
            carrier_id=shipment.transportador_id,
            desired_delivery_at=shipment.hora_entrega_sugerida,
            actual_delivery_at=delivered_at,
            delay_seconds=delay,
            delay_days=days,
            delay_hours=hours,
            delay_minutes=minutes,
        )
        db.add(record)
    else:
        record.carrier_id = shipment.transportador_id
        record.desired_delivery_at = shipment.hora_entrega_sugerida
        record.actual_delivery_at = delivered_at
        record.delay_seconds = delay
        record.delay_days = days
        record.delay_hours = hours
        record.delay_minutes = minutes
    return record
