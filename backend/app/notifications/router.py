"""Endpoints de notificaciones derivadas de la actividad del usuario."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import exists, or_, select
from sqlalchemy.orm import Session

from app.auth.guards import require_permission
from app.auth.models import AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.db.session import get_db
from app.incidents.models import ShipmentIncidentRecord
from app.notifications import preferences
from app.notifications.derivation import (
    build_bid_item,
    build_created_item,
    build_incident_item,
    build_status_item,
)
from app.notifications.models import NotificationRead
from app.notifications.schemas import (
    NotificationFeed,
    NotificationItem,
    NotificationPreferenceItem,
    NotificationPreferencesOut,
    NotificationPreferencesUpdateCommand,
    NotificationPreferenceUpdateCommand,
    NotificationReadResult,
)
from app.shipments.models import BidRecord, ShipmentRecord, ShipmentStatusHistory
from app.shipping_routes.models import ShippingRoute, ShippingRoutePackage

router = APIRouter(tags=["notificaciones"])

SOURCE_LIMIT = 200


def _draft_route_package_exists():
    return exists(
        select(ShippingRoutePackage.id)
        .join(ShippingRoute, ShippingRoute.id == ShippingRoutePackage.route_id)
        .where(
            ShippingRoutePackage.shipment_id == ShipmentRecord.id,
            ShippingRoute.status == "BORRADOR",
        )
    )


def _related_shipments(db: Session, user_id: UUID) -> list[ShipmentRecord]:
    statement = select(ShipmentRecord).where(
        ShipmentRecord.deleted_at.is_(None),
        ~_draft_route_package_exists(),
        or_(
            ShipmentRecord.remitente_id == user_id,
            ShipmentRecord.destinatario_id == user_id,
            ShipmentRecord.transportador_id == user_id,
        ),
    )
    return list(db.scalars(statement))


def _names_by_id(db: Session, ids: set[UUID]) -> dict[UUID, str]:
    if not ids:
        return {}
    rows = db.scalars(select(AppUser).where(AppUser.id.in_(ids)))
    return {row.id: row.name for row in rows}


def _derive_items(
    db: Session, user_id: UUID, shipments: list[ShipmentRecord]
) -> list[NotificationItem]:
    if not shipments:
        return []

    shipments_by_id = {shipment.id: shipment for shipment in shipments}
    shipment_ids = list(shipments_by_id)

    history = list(
        db.scalars(
            select(ShipmentStatusHistory)
            .where(
                ShipmentStatusHistory.shipment_id.in_(shipment_ids),
                ShipmentStatusHistory.actor_id != user_id,
            )
            .order_by(ShipmentStatusHistory.occurred_at.desc())
            .limit(SOURCE_LIMIT)
        )
    )

    incident_rows = list(
        db.scalars(
            select(ShipmentIncidentRecord)
            .where(
                ShipmentIncidentRecord.shipment_id.in_(shipment_ids),
                ShipmentIncidentRecord.reporter_id != user_id,
            )
            .order_by(ShipmentIncidentRecord.occurred_at.desc())
            .limit(SOURCE_LIMIT)
        )
    )

    own_shipment_ids = [
        shipment.id for shipment in shipments if shipment.remitente_id == user_id
    ]
    # Envíos creados a nombre del usuario como destinatario registrado.
    received_shipments = [
        shipment
        for shipment in shipments
        if shipment.destinatario_id == user_id
        and shipment.remitente_id != user_id
        and shipment.created_at is not None
    ]
    bid_rows = (
        list(
            db.scalars(
                select(BidRecord)
                .where(
                    BidRecord.shipment_id.in_(own_shipment_ids),
                    BidRecord.transportista_id != user_id,
                )
                .order_by(BidRecord.created_at.desc())
                .limit(SOURCE_LIMIT)
            )
        )
        if own_shipment_ids
        else []
    )

    actor_ids = {row.actor_id for row in history if row.actor_id}
    actor_ids.update(row.transportista_id for row in bid_rows)
    actor_ids.update(row.reporter_id for row in incident_rows if row.reporter_id)
    actor_ids.update(shipment.remitente_id for shipment in received_shipments)
    names = _names_by_id(db, actor_ids)

    items: list[NotificationItem] = []

    for shipment in received_shipments:
        items.append(
            build_created_item(
                notification_id=f"created:{shipment.id}",
                shipment_id=str(shipment.id),
                created_at=shipment.created_at,
                sender_name=names.get(shipment.remitente_id),
                destination=shipment.dir_entrega,
            )
        )

    for row in history:
        shipment = shipments_by_id.get(row.shipment_id)
        if shipment is None or not row.to_status:
            continue
        items.append(
            build_status_item(
                notification_id=f"status:{row.id}",
                status=row.to_status,
                shipment_id=str(shipment.id),
                created_at=row.occurred_at,
                actor_name=names.get(row.actor_id) if row.actor_id else None,
                detail=row.observation if row.to_status == "DEVOLUCION" else None,
            )
        )

    for row in bid_rows:
        shipment = shipments_by_id.get(row.shipment_id)
        if shipment is None:
            continue
        items.append(
            build_bid_item(
                notification_id=f"bid:{row.id}",
                shipment_id=str(shipment.id),
                created_at=row.created_at,
                carrier_name=names.get(row.transportista_id),
                amount=row.monto,
                currency=row.moneda,
                destination=shipment.dir_entrega,
            )
        )

    for row in incident_rows:
        shipment = shipments_by_id.get(row.shipment_id)
        if shipment is None:
            continue
        items.append(
            build_incident_item(
                notification_id=f"incident:{row.id}",
                shipment_id=str(shipment.id),
                created_at=row.occurred_at,
                severity_label=row.severity_label,
                description=row.description,
            )
        )

    items.sort(key=lambda item: item.created_at, reverse=True)
    return items


def _read_ids(db: Session, user_id: str) -> set[str]:
    return set(
        db.scalars(
            select(NotificationRead.notification_id).where(
                NotificationRead.user_id == user_id
            )
        )
    )


def _filter_enabled_items(
    db: Session,
    user_id: UUID,
    items: list[NotificationItem],
) -> list[NotificationItem]:
    preference_map = preferences.get_user_preference_map(db, user_id)
    if not preference_map:
        return items
    return [
        item
        for item in items
        if preference_map.get(item.notification_code, True)
    ]


def _preference_item(data: preferences.NotificationPreferenceData) -> NotificationPreferenceItem:
    return NotificationPreferenceItem(
        code=data.code,
        name=data.name,
        description=data.description,
        category=data.category,
        in_app_enabled=data.in_app_enabled,
        email_enabled=data.email_enabled,
        enabled=data.enabled,
        updated_at=data.updated_at,
    )


def _preferences_out(
    db: Session,
    user_id: UUID,
) -> NotificationPreferencesOut:
    items = [
        _preference_item(data)
        for data in preferences.list_notification_preferences(db, user_id)
    ]
    return NotificationPreferencesOut(
        items=items,
        enabled_count=sum(1 for item in items if item.enabled),
        total_count=len(items),
    )


def _target_user(db: Session, user_id: str) -> AppUser:
    try:
        target_id = UUID(user_id)
    except (ValueError, TypeError, AttributeError) as exc:
        raise HTTPException(status_code=404, detail="Usuario no encontrado") from exc
    target = db.get(AppUser, target_id)
    if target is None:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    return target


@router.get(
    "/admin/users/{user_id}/notifications/preferences",
    response_model=NotificationPreferencesOut,
)
def admin_get_user_notification_preferences(
    user_id: str,
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(
        require_permission("user:manage", admin_only=True)
    ),
) -> NotificationPreferencesOut:
    target = _target_user(db, user_id)
    return _preferences_out(db, target.id)


@router.put(
    "/admin/users/{user_id}/notifications/preferences",
    response_model=NotificationPreferencesOut,
)
def admin_update_user_notification_preferences(
    user_id: str,
    command: NotificationPreferencesUpdateCommand,
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(
        require_permission("user:manage", admin_only=True)
    ),
) -> NotificationPreferencesOut:
    target = _target_user(db, user_id)
    try:
        preferences.update_notification_preferences(
            db,
            target.id,
            [(item.code, item.enabled) for item in command.items],
        )
        db.commit()
    except preferences.NotificationPreferenceNotFoundError as exc:
        db.rollback()
        raise HTTPException(
            status_code=404,
            detail=f"Notificación no encontrada: {exc}",
        ) from exc
    except Exception:
        db.rollback()
        raise
    return _preferences_out(db, target.id)


@router.put(
    "/admin/users/{user_id}/notifications/preferences/{code}",
    response_model=NotificationPreferenceItem,
)
def admin_update_user_notification_preference(
    user_id: str,
    code: str,
    command: NotificationPreferenceUpdateCommand,
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(
        require_permission("user:manage", admin_only=True)
    ),
) -> NotificationPreferenceItem:
    target = _target_user(db, user_id)
    try:
        data = preferences.update_notification_preference(
            db,
            target.id,
            code,
            command.enabled,
        )
        db.commit()
    except preferences.NotificationPreferenceNotFoundError as exc:
        db.rollback()
        raise HTTPException(
            status_code=404,
            detail=f"Notificación no encontrada: {exc}",
        ) from exc
    except Exception:
        db.rollback()
        raise
    return _preference_item(data)


@router.get("/notifications/preferences", response_model=NotificationPreferencesOut)
def get_notification_preferences(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NotificationPreferencesOut:
    return _preferences_out(db, UUID(user.id))


@router.put(
    "/notifications/preferences",
    response_model=NotificationPreferencesOut,
)
def update_notification_preferences(
    command: NotificationPreferencesUpdateCommand,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NotificationPreferencesOut:
    try:
        preferences.update_notification_preferences(
            db,
            UUID(user.id),
            [(item.code, item.enabled) for item in command.items],
        )
        db.commit()
    except preferences.NotificationPreferenceNotFoundError as exc:
        db.rollback()
        raise HTTPException(
            status_code=404,
            detail=f"Notificación no encontrada: {exc}",
        ) from exc
    except Exception:
        db.rollback()
        raise
    return _preferences_out(db, UUID(user.id))


@router.put(
    "/notifications/preferences/{code}",
    response_model=NotificationPreferenceItem,
)
def update_notification_preference(
    code: str,
    command: NotificationPreferenceUpdateCommand,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NotificationPreferenceItem:
    try:
        data = preferences.update_notification_preference(
            db,
            UUID(user.id),
            code,
            command.enabled,
        )
        db.commit()
    except preferences.NotificationPreferenceNotFoundError as exc:
        db.rollback()
        raise HTTPException(
            status_code=404,
            detail=f"Notificación no encontrada: {exc}",
        ) from exc
    except Exception:
        db.rollback()
        raise
    return _preference_item(data)


@router.get("/notifications", response_model=NotificationFeed)
def list_notifications(
    limit: int = Query(default=50, ge=1, le=200),
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NotificationFeed:
    user_uuid = UUID(user.id)
    shipments = _related_shipments(db, user_uuid)
    items = _filter_enabled_items(
        db,
        user_uuid,
        _derive_items(db, user_uuid, shipments),
    )
    read_ids = _read_ids(db, user.id)

    unread_count = sum(1 for item in items if item.id not in read_ids)
    page = [
        item.model_copy(update={"read": item.id in read_ids}) for item in items[:limit]
    ]
    return NotificationFeed(items=page, unread_count=unread_count, total_count=len(items))


@router.post(
    "/notifications/{notification_id}/read", response_model=NotificationReadResult
)
def mark_notification_read(
    notification_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NotificationReadResult:
    user_uuid = UUID(user.id)
    shipments = _related_shipments(db, user_uuid)
    valid_ids = {
        item.id
        for item in _filter_enabled_items(
            db,
            user_uuid,
            _derive_items(db, user_uuid, shipments),
        )
    }
    if notification_id not in valid_ids:
        raise HTTPException(status_code=404, detail="Notificación no encontrada")

    existing = db.scalar(
        select(NotificationRead).where(
            NotificationRead.user_id == user.id,
            NotificationRead.notification_id == notification_id,
        )
    )
    if existing is None:
        db.add(NotificationRead(user_id=user.id, notification_id=notification_id))
        db.commit()
    return NotificationReadResult(marked=1)


@router.post("/notifications/read-all", response_model=NotificationReadResult)
def mark_all_notifications_read(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NotificationReadResult:
    user_uuid = UUID(user.id)
    shipments = _related_shipments(db, user_uuid)
    items = _filter_enabled_items(
        db,
        user_uuid,
        _derive_items(db, user_uuid, shipments),
    )
    read_ids = _read_ids(db, user.id)
    pending = [item.id for item in items if item.id not in read_ids]
    for notification_id in pending:
        db.add(NotificationRead(user_id=user.id, notification_id=notification_id))
    if pending:
        db.commit()
    return NotificationReadResult(marked=len(pending))
