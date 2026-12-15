from __future__ import annotations

from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from statistics import mean
from typing import Iterable, Literal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.admin.schemas import (
    AdminMetricsRead,
    MetricsPeriod,
    MetricsSeriesPoint,
    MetricsTotals,
    RatingMetric,
    StatusMetric,
    TransitionMetric,
)
from app.auth.models import AppUser
from app.core.timezone import local_day_start, local_today, to_local
from app.events.models import StoredEvent
from app.incidents.models import ShipmentIncidentRecord
from app.ratings.models import ShipmentRatingRecord
from app.shipments.models import BidRecord, ShipmentRecord, ShipmentStatusHistory
from app.shipments.visibility import exclude_route_packages


Granularity = Literal["day", "month", "year"]


def _utc_start(value: date) -> datetime:
    return local_day_start(value)


def _default_range(granularity: Granularity, today: date) -> tuple[date, date]:
    if granularity == "year":
        return date(today.year - 4, 1, 1), date(today.year, 12, 31)
    if granularity == "month":
        first = date(today.year, today.month, 1)
        return date(first.year - (1 if first.month <= 12 else 0), first.month, 1), today
    return today - timedelta(days=29), today


def _next_month(value: date) -> date:
    if value.month == 12:
        return date(value.year + 1, 1, 1)
    return date(value.year, value.month + 1, 1)


def _buckets(start: date, end: date, granularity: Granularity) -> list[date]:
    values: list[date] = []
    current = start
    while current <= end:
        values.append(current)
        if granularity == "day":
            current += timedelta(days=1)
        elif granularity == "month":
            current = _next_month(current.replace(day=1))
        else:
            current = date(current.year + 1, 1, 1)
    return values


def _bucket(value: datetime, granularity: Granularity) -> str:
    local = to_local(value)
    if granularity == "year":
        return local.strftime("%Y")
    if granularity == "month":
        return local.strftime("%Y-%m")
    return local.date().isoformat()


def _bucket_label(value: date, granularity: Granularity) -> str:
    if granularity == "year":
        return value.strftime("%Y")
    if granularity == "month":
        return value.strftime("%Y-%m")
    return value.isoformat()


def _hours(start: datetime | None, end: datetime | None) -> float | None:
    if not start or not end:
        return None
    return max(0.0, (end - start).total_seconds() / 3600)


def _average(values: Iterable[float | None]) -> float | None:
    cleaned = [value for value in values if value is not None]
    return round(mean(cleaned), 2) if cleaned else None


def _safe_datetime(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def build_metrics(
    db: Session,
    *,
    granularity: Granularity = "day",
    start: date | None = None,
    end: date | None = None,
) -> AdminMetricsRead:
    today = local_today()
    default_start, default_end = _default_range(granularity, today)
    start = start or default_start
    end = end or default_end
    if end < start:
        raise ValueError("La fecha final debe ser mayor o igual a la fecha inicial")
    start_at = _utc_start(start)
    end_at = _utc_start(end + timedelta(days=1))

    shipments = db.scalars(
        exclude_route_packages(
            select(ShipmentRecord).where(
                ShipmentRecord.created_at < end_at,
                ShipmentRecord.deleted_at.is_(None),
            )
        )
    ).all()
    period_shipments = [
        shipment
        for shipment in shipments
        if start_at <= _safe_datetime(shipment.created_at) < end_at
    ]
    period_deliveries = [
        shipment
        for shipment in shipments
        if shipment.hora_entrega_real
        and start_at <= _safe_datetime(shipment.hora_entrega_real) < end_at
    ]
    shipment_ids = {shipment.id for shipment in shipments}

    histories = db.execute(
        select(
            ShipmentStatusHistory.id,
            ShipmentStatusHistory.shipment_id,
            ShipmentStatusHistory.from_status,
            ShipmentStatusHistory.to_status,
            ShipmentStatusHistory.actor_id,
            ShipmentStatusHistory.observation,
            ShipmentStatusHistory.occurred_at,
        )
        .where(
            ShipmentStatusHistory.shipment_id.in_(shipment_ids) if shipment_ids else False,
            ShipmentStatusHistory.occurred_at < end_at,
        )
        .order_by(ShipmentStatusHistory.shipment_id, ShipmentStatusHistory.occurred_at)
    ).all()
    period_histories = [
        item
        for item in histories
        if start_at <= _safe_datetime(item.occurred_at) < end_at
    ]

    bids = db.scalars(
        select(BidRecord).where(
            BidRecord.created_at >= start_at,
            BidRecord.created_at < end_at,
        )
    ).all()
    incidents = db.scalars(
        select(ShipmentIncidentRecord).where(
            ShipmentIncidentRecord.occurred_at >= start_at,
            ShipmentIncidentRecord.occurred_at < end_at,
        )
    ).all()
    ratings = db.scalars(
        select(ShipmentRatingRecord).where(
            ShipmentRatingRecord.created_at >= start_at,
            ShipmentRatingRecord.created_at < end_at,
        )
    ).all()
    user_ids = {rating.rated_user_id for rating in ratings}
    users = db.scalars(select(AppUser).where(AppUser.id.in_(user_ids))).all() if user_ids else []
    role_by_user = {user.id: user.role.lower() for user in users}

    transition_groups: dict[tuple[str | None, str], list[float]] = defaultdict(list)
    all_transition_hours: list[float] = []
    time_to_pickup: list[float] = []
    time_in_transit: list[float] = []
    transitions_by_shipment: dict[UUID, list[ShipmentStatusHistory]] = defaultdict(list)
    for item in histories:
        transitions_by_shipment[item.shipment_id].append(item)
        item_time = _safe_datetime(item.occurred_at)
        if start_at <= item_time < end_at:
            previous = transitions_by_shipment[item.shipment_id][-2] if len(transitions_by_shipment[item.shipment_id]) > 1 else None
            interval = _hours(_safe_datetime(previous.occurred_at) if previous else None, item_time)
            if interval is not None:
                transition_groups[(item.from_status, item.to_status)].append(interval)
                all_transition_hours.append(interval)
                if item.from_status == "PENDIENTE_RECOGIDA" and item.to_status == "EN_TRANSITO":
                    time_in_transit.append(interval)

    shipment_created_at = {
        shipment.id: _safe_datetime(shipment.created_at)
        for shipment in shipments
    }
    for shipment_id, items in transitions_by_shipment.items():
        first_pickup = next((item for item in items if item.to_status == "PENDIENTE_RECOGIDA"), None)
        if first_pickup:
            time_to_pickup.append(
                _hours(shipment_created_at.get(shipment_id), _safe_datetime(first_pickup.occurred_at))
            )

    transition_intervals = [
        TransitionMetric(
            from_status=from_status,
            to_status=to_status,
            count=len(values),
            average_hours=round(mean(values), 2) if values else None,
            minimum_hours=round(min(values), 2) if values else None,
            maximum_hours=round(max(values), 2) if values else None,
        )
        for (from_status, to_status), values in sorted(transition_groups.items(), key=lambda item: len(item[1]), reverse=True)
    ]

    series_shipments = Counter(_bucket(_safe_datetime(item.created_at), granularity) for item in period_shipments)
    series_deliveries = Counter(_bucket(_safe_datetime(item.hora_entrega_real), granularity) for item in period_deliveries if item.hora_entrega_real)
    series_transitions = Counter(_bucket(_safe_datetime(item.occurred_at), granularity) for item in period_histories)
    series = [
        MetricsSeriesPoint(
            bucket=_bucket_label(bucket, granularity),
            shipments=series_shipments.get(_bucket_label(bucket, granularity), 0),
            deliveries=series_deliveries.get(_bucket_label(bucket, granularity), 0),
            transitions=series_transitions.get(_bucket_label(bucket, granularity), 0),
        )
        for bucket in _buckets(start, end, granularity)
    ]

    delivery_hours = [_hours(_safe_datetime(item.created_at), _safe_datetime(item.hora_entrega_real)) for item in period_deliveries]
    on_time = [
        item
        for item in period_deliveries
        if item.hora_entrega_sugerida and item.hora_entrega_real
    ]
    on_time_rate = (
        round(sum(_safe_datetime(item.hora_entrega_real) <= _safe_datetime(item.hora_entrega_sugerida) for item in on_time) / len(on_time) * 100, 2)
        if on_time
        else None
    )
    registered = sum(1 for item in period_deliveries if not item.receptor_no_registrado)
    unregistered = len(period_deliveries) - registered

    rating_groups: dict[str, list[ShipmentRatingRecord]] = defaultdict(list)
    for rating in ratings:
        role = role_by_user.get(rating.rated_user_id, "desconocido")
        rating_groups[role].append(rating)
    ratings_by_actor = [
        RatingMetric(
            actor_role=role,
            ratings_count=len(items),
            average=round(mean((item.punctuality + item.package_condition + item.communication) / 3 for item in items), 2),
            punctuality=round(mean(item.punctuality for item in items), 2),
            package_condition=round(mean(item.package_condition for item in items), 2),
            communication=round(mean(item.communication for item in items), 2),
        )
        for role, items in sorted(rating_groups.items())
    ]

    status_counts = Counter(item.estado for item in shipments if item.created_at < end_at)
    return AdminMetricsRead(
        period=MetricsPeriod(start=start.isoformat(), end=end.isoformat(), granularity=granularity),
        totals=MetricsTotals(
            shipments_created=len(period_shipments),
            deliveries=len(period_deliveries),
            transitions=len(period_histories),
            bids=len(bids),
            incidents=len(incidents),
            registered_recipient_deliveries=registered,
            unregistered_recipient_deliveries=unregistered,
            average_delivery_hours=_average(delivery_hours),
            average_transition_hours=_average(all_transition_hours),
            average_time_to_pickup_hours=_average(time_to_pickup),
            average_time_in_transit_hours=_average(time_in_transit),
            on_time_delivery_rate=on_time_rate,
        ),
        series=series,
        transition_intervals=transition_intervals,
        ratings_by_actor=ratings_by_actor,
        status_distribution=[StatusMetric(status=status, count=count) for status, count in status_counts.most_common()],
    )
