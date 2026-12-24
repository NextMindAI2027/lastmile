from collections import Counter
from datetime import date, datetime, timedelta
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.admin.metrics import build_metrics
from app.admin.schemas import (
    AdminEventRead,
    AdminMetricsRead,
    AdminNodeRead,
    AdminSeriesPoint,
    AdminStandardMetricsRead,
    AdminStatusCount,
    AdminSummaryRead,
    AdminTotals,
    AdminUserCreateCommand,
    AdminUserRead,
    AdminUserUpdateCommand,
    AdminVersionHistoryRead,
)
from app.admin.standard_metrics import build_standard_metrics
from app.admin.users import (
    create_admin_user,
    deactivate_admin_user,
    to_admin_user_read,
    unblock_carrier_bids,
    update_admin_user,
)
from app.admin.version_history import VersionHistoryRecord
from app.auth.guards import require_permission
from app.auth.models import AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import normalize_role
from app.core.timezone import local_day_start, local_today, to_local
from app.db.session import get_db
from app.events.models import StoredEvent
from app.incidents.models import ShipmentIncidentRecord
from app.shipments.models import ShipmentRecord
from app.shipping_routes.models import ShippingRoute

router = APIRouter(prefix="/admin", tags=["administración"])


def _start_of_day(day: date) -> datetime:
    return local_day_start(day)


def _actor_users(db: Session, events: list[StoredEvent]) -> dict[str, AppUser]:
    actor_ids: set[UUID] = set()
    for event in events:
        try:
            actor_ids.add(UUID(str(event.actor_id)))
        except (ValueError, TypeError):
            continue
    if not actor_ids:
        return {}
    users = db.scalars(select(AppUser).where(AppUser.id.in_(actor_ids))).all()
    return {str(user.id): user for user in users}


def _to_event_read(event: StoredEvent, actors: dict[str, AppUser]) -> AdminEventRead:
    actor = actors.get(str(event.actor_id))
    return AdminEventRead(
        id=event.id,
        event_type=event.event_type,
        aggregate_type=event.aggregate_type,
        aggregate_id=event.aggregate_id,
        actor_id=event.actor_id,
        actor_name=actor.name if actor else None,
        actor_role=normalize_role(actor.role) if actor else None,
        version=event.version,
        occurred_at=event.occurred_at,
        payload=event.payload or {},
    )


@router.get("/summary", response_model=AdminSummaryRead)
def get_summary(
    days: int = Query(default=7, ge=1, le=365),
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(require_permission("dashboard:read_all", admin_only=True)),
) -> AdminSummaryRead:
    today = local_today()
    start_day = today - timedelta(days=days - 1)
    start_at = _start_of_day(start_day)
    today_at = _start_of_day(today)

    packages_total = db.scalar(
        select(func.count()).select_from(ShipmentRecord).where(ShipmentRecord.estado != "CERRADO")
    ) or 0
    routes_total = db.scalar(select(func.count()).select_from(ShippingRoute)) or 0
    users_total = db.scalar(select(func.count()).select_from(AppUser)) or 0
    incidents_total = db.scalar(select(func.count()).select_from(ShipmentIncidentRecord)) or 0
    nodes_total = (
        db.scalar(
            select(func.count())
            .select_from(AppUser)
            .where(AppUser.bc_node_id.is_not(None), AppUser.bc_node_id != "")
        )
        or 0
    )

    active_nodes = (
        db.scalar(
            select(func.count())
            .select_from(AppUser)
            .where(
                AppUser.bc_node_id.is_not(None),
                AppUser.bc_node_id != "",
                AppUser.is_active.is_(True),
            )
        )
        or 0
    )
    transactions_total = db.scalar(select(func.count()).select_from(StoredEvent)) or 0
    events_today = (
        db.scalar(
            select(func.count())
            .select_from(StoredEvent)
            .where(StoredEvent.occurred_at >= today_at)
        )
        or 0
    )

    status_rows = db.execute(
        select(ShipmentRecord.estado, func.count())
        .where(ShipmentRecord.estado != "CERRADO")
        .group_by(ShipmentRecord.estado)
    ).all()
    status_counts = {estado: int(total) for estado, total in status_rows}

    period_events = db.scalars(
        select(StoredEvent).where(StoredEvent.occurred_at >= start_at)
    ).all()
    package_dates = db.scalars(
        select(ShipmentRecord.created_at).where(
            ShipmentRecord.created_at >= start_at,
            ShipmentRecord.estado != "CERRADO",
        )
    ).all()
    delivery_dates = db.scalars(
        select(ShipmentRecord.hora_entrega_real).where(
            ShipmentRecord.hora_entrega_real.is_not(None),
            ShipmentRecord.hora_entrega_real >= start_at,
            ShipmentRecord.estado != "CERRADO",
        )
    ).all()

    packages_by_day = Counter(to_local(value).date().isoformat() for value in package_dates if value)
    deliveries_by_day = Counter(to_local(value).date().isoformat() for value in delivery_dates if value)
    events_by_day = Counter(to_local(event.occurred_at).date().isoformat() for event in period_events)

    series = [
        AdminSeriesPoint(
            date=(start_day + timedelta(days=offset)).isoformat(),
            packages=packages_by_day.get((start_day + timedelta(days=offset)).isoformat(), 0),
            transactions=events_by_day.get((start_day + timedelta(days=offset)).isoformat(), 0),
            deliveries=deliveries_by_day.get((start_day + timedelta(days=offset)).isoformat(), 0),
        )
        for offset in range(days)
    ]

    recent_events = db.scalars(
        select(StoredEvent).order_by(StoredEvent.occurred_at.desc()).limit(8)
    ).all()
    actors = _actor_users(db, recent_events)

    return AdminSummaryRead(
        days=days,
        totals=AdminTotals(
            packages=packages_total,
            routes=routes_total,
            incidents=incidents_total,
            users=users_total,
            nodes=nodes_total,
            active_nodes=active_nodes,
            transactions=transactions_total,
            transactions_period=len(period_events),
            events_today=events_today,
            delivered=status_counts.get("ENTREGADO", 0),
            in_transit=status_counts.get("EN_TRANSITO", 0)
            + status_counts.get("DEVOLUCION", 0)
            + status_counts.get("DEVOLUCION_EN_TRANSITO", 0),
            pending=status_counts.get("PENDIENTE_RECOGIDA", 0),
            cancelled=status_counts.get("CANCELADA", 0),
        ),
        series=series,
        statuses=[
            AdminStatusCount(status=estado, count=total)
            for estado, total in sorted(status_counts.items(), key=lambda row: row[1], reverse=True)
        ],
        recent_events=[_to_event_read(event, actors) for event in recent_events],
    )


@router.get("/metrics", response_model=AdminMetricsRead)
def get_metrics(
    granularity: Literal["day", "month", "year"] = Query(default="day"),
    start: date | None = Query(default=None),
    end: date | None = Query(default=None),
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(require_permission("dashboard:read_all", admin_only=True)),
) -> AdminMetricsRead:
    try:
        return build_metrics(db, granularity=granularity, start=start, end=end)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/metrics/standard", response_model=AdminStandardMetricsRead)
def get_standard_metrics(
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(require_permission("dashboard:read_all", admin_only=True)),
) -> AdminStandardMetricsRead:
    return build_standard_metrics(db)


@router.get("/version-history", response_model=list[AdminVersionHistoryRead])
def list_version_history(
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(require_permission("dashboard:read_all", admin_only=True)),
) -> list[AdminVersionHistoryRead]:
    rows = db.scalars(
        select(VersionHistoryRecord)
        .order_by(VersionHistoryRecord.id.desc())
        .limit(limit)
    ).all()
    return [
        AdminVersionHistoryRead(
            id=row.id,
            version=row.version,
            semantic_version=row.semantic_version,
            build_date=row.build_date,
            change_type=row.change_type,
            title=row.title,
            changes=list(row.changes or []),
            created_at=row.created_at,
        )
        for row in rows
    ]


@router.get("/users", response_model=list[AdminUserRead])
def list_users(
    query: str | None = Query(default=None, max_length=160),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(require_permission("user:read_all", admin_only=True)),
) -> list[AdminUserRead]:
    statement = select(AppUser)
    if query and query.strip():
        pattern = f"%{query.strip()}%"
        statement = statement.where(
            or_(
                AppUser.name.ilike(pattern),
                AppUser.email.ilike(pattern),
                AppUser.company.ilike(pattern),
            )
        )
    users = db.scalars(statement.order_by(AppUser.created_at.desc()).limit(limit)).all()
    return [to_admin_user_read(user) for user in users]


@router.get("/blocked-carriers", response_model=list[AdminUserRead])
def list_blocked_carriers(
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(require_permission("user:read_all", admin_only=True)),
) -> list[AdminUserRead]:
    carriers = db.scalars(
        select(AppUser)
        .where(
            AppUser.role == "transportista",
            AppUser.bids_blocked.is_(True),
        )
        .order_by(AppUser.bids_blocked_at.desc(), AppUser.created_at.desc())
    ).all()
    return [to_admin_user_read(carrier) for carrier in carriers]


@router.get("/users/{user_id}", response_model=AdminUserRead)
def get_user(
    user_id: str,
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(require_permission("user:read_all", admin_only=True)),
) -> AdminUserRead:
    try:
        identifier = UUID(user_id)
    except (ValueError, AttributeError) as exc:
        raise HTTPException(status_code=404, detail="Usuario no encontrado") from exc
    user = db.get(AppUser, identifier)
    if user is None:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    return to_admin_user_read(user)


@router.post("/users", response_model=AdminUserRead, status_code=status.HTTP_201_CREATED)
def create_user(
    command: AdminUserCreateCommand,
    request: Request,
    db: Session = Depends(get_db),
    admin: AuthenticatedUser = Depends(require_permission("user:manage", admin_only=True)),
) -> AdminUserRead:
    return create_admin_user(command, db=db, admin=admin, request=request)


@router.patch("/users/{user_id}", response_model=AdminUserRead)
def update_user(
    user_id: str,
    command: AdminUserUpdateCommand,
    request: Request,
    db: Session = Depends(get_db),
    admin: AuthenticatedUser = Depends(require_permission("user:manage", admin_only=True)),
) -> AdminUserRead:
    return update_admin_user(user_id, command, db=db, admin=admin, request=request)


@router.post("/users/{user_id}/unblock-bids", response_model=AdminUserRead)
def unblock_user_bids(
    user_id: str,
    request: Request,
    db: Session = Depends(get_db),
    admin: AuthenticatedUser = Depends(require_permission("user:manage", admin_only=True)),
) -> AdminUserRead:
    return unblock_carrier_bids(user_id, db=db, admin=admin, request=request)


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(
    user_id: str,
    request: Request,
    db: Session = Depends(get_db),
    admin: AuthenticatedUser = Depends(require_permission("user:manage", admin_only=True)),
) -> Response:
    deactivate_admin_user(user_id, db=db, admin=admin, request=request)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/events", response_model=list[AdminEventRead])
def list_events(
    limit: int = Query(default=50, ge=1, le=500),
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(require_permission("transaction:read_all", admin_only=True)),
) -> list[AdminEventRead]:
    events = db.scalars(
        select(StoredEvent).order_by(StoredEvent.occurred_at.desc()).limit(limit)
    ).all()
    actors = _actor_users(db, events)
    return [_to_event_read(event, actors) for event in events]


@router.get("/nodes", response_model=list[AdminNodeRead])
def list_nodes(
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(require_permission("network:read", admin_only=True)),
) -> list[AdminNodeRead]:
    nodes = db.scalars(
        select(AppUser)
        .where(AppUser.bc_node_id.is_not(None), AppUser.bc_node_id != "")
        .order_by(AppUser.created_at.desc())
        .limit(limit)
    ).all()
    return [
        AdminNodeRead(
            id=str(node.id),
            name=node.name,
            email=node.email,
            role=normalize_role(node.role),
            bc_node_id=node.bc_node_id,
            is_active=bool(node.is_active),
            created_at=node.created_at,
        )
        for node in nodes
    ]
