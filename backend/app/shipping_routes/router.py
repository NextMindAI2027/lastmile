"""API de rutas de envío con varios destinatarios."""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import false, func, select
from sqlalchemy.orm import Session

from app.auth.models import AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.commissions.service import settle_shipment_commissions
from app.core.config import settings
from app.db.session import get_db
from app.geo import service as geo_service
from app.shipments.addresses import (
    DESTINATION_KIND,
    ORIGIN_KIND,
    persist_shipment_address,
    validate_address_data,
)
from app.shipments.durations import record_carrier_delivery_delay
from app.shipments.email_notifications import notify_shipment_transition
from app.shipments.evidence import ensure_pickup_evidence
from app.shipments.qr import ensure_qr_token, issue_qr_token
from app.shipments.models import (
    ShipmentAttachment,
    ShipmentContact,
    ShipmentRecord,
    ShipmentReturn,
    ShipmentStatusHistory,
)
from app.shipments.queries import (
    CARRIER_BIDS_BLOCKED_DETAIL,
    carrier_bids_blocked,
    shares_email_with_user,
)
from app.shipments.router import _record_status_transition
from app.shipments.schemas import (
    PickupQrTokenOut,
    ShipmentAddressCommand,
    ShipmentAttachmentOut,
)
from app.shipping_routes.models import (
    ShippingRoute,
    ShippingRouteBid,
    ShippingRouteBidDelivery,
    ShippingRouteBidTrip,
    ShippingRoutePackage,
    ShippingRouteRecipient,
)
from app.shipping_routes.receipt import build_route_receipt_pdf
from app.shipping_routes.schemas import (
    AvailableShippingRouteOut,
    RouteBidCreateCommand,
    RouteBidDeliveryOut,
    RouteBidOut,
    RouteBidTripOut,
    RouteCancelCommand,
    RoutePackageActionCommand,
    RoutePackageOut,
    RoutePickupQrCommand,
    RouteReceiptOut,
    RouteReceiptPackageOut,
    RouteRecipientCommand,
    RouteRecipientOut,
    RouteReturnActionCommand,
    RouteReturnQrCommand,
    RouteReturnQrOut,
    ShippingRouteCreateCommand,
    ShippingRouteOut,
)

router = APIRouter(prefix="/shipping-routes", tags=["rutas de envío"])

PACKAGE_DONE = {"ENTREGADO", "CERRADO"}
PACKAGE_ALERT = {
    "INCIDENTE",
    "NO_ENTREGADO",
    "DEVOLUCION",
    "DEVOLUCION_EN_TRANSITO",
    "DEVOLUCION_RECIBIDA",
    "CANCELADA",
}
RETURN_STATUS_ORDER = ("DEVOLUCION", "DEVOLUCION_EN_TRANSITO", "DEVOLUCION_RECIBIDA")
ROUTE_EDITABLE_STATUSES = {"BORRADOR", "EN_PUJA"}


def _route_code(route_id: UUID) -> str:
    return str(route_id).split("-", 1)[0].upper()


def _route_sender_matches_email(email: str | None):
    normalized = (email or "").strip().lower()
    if not normalized:
        return false()
    return (
        select(AppUser.id)
        .where(
            AppUser.id == ShippingRoute.sender_id,
            func.lower(AppUser.email) == normalized,
        )
        .correlate(ShippingRoute)
        .exists()
    )


def _route_sender_shares_email(db: Session, route: ShippingRoute, email: str | None) -> bool:
    return shares_email_with_user(db, route.sender_id, email)


def _package_status(statuses: list[str]) -> str:
    if not statuses:
        return "EN_PUJA"
    normalized = [value.strip().upper() for value in statuses]
    if all(value == "CERRADO" for value in normalized):
        return "CERRADO"
    if all(value in PACKAGE_DONE for value in normalized):
        return "ENTREGADO"
    non_closed = [value for value in normalized if value != "CERRADO"]
    if non_closed and all(value in RETURN_STATUS_ORDER for value in non_closed):
        for candidate in RETURN_STATUS_ORDER:
            if any(value == candidate for value in non_closed):
                return candidate
    if any(value in PACKAGE_ALERT for value in normalized):
        return "INCIDENTE"
    if all(value == "EN_TRANSITO" for value in normalized):
        return "EN_TRANSITO"
    if all(value == "PENDIENTE_RECOGIDA" for value in normalized):
        return "PENDIENTE_RECOGIDA"
    if all(value == "EN_PUJA" for value in normalized):
        return "EN_PUJA"
    # Si los estados no coinciden, la ruta conserva el estado más temprano
    # del flujo y no avanza hasta que todos los paquetes coincidan.
    for candidate in ("EN_PUJA", "PENDIENTE_RECOGIDA", "EN_TRANSITO"):
        if any(value == candidate for value in normalized):
            return candidate
    return "EN_PUJA"


def _resolve_registered_recipient(db: Session, recipient: RouteRecipientCommand) -> AppUser:
    email = recipient.recipient_email.strip().lower()
    if not email:
        raise HTTPException(
            status_code=422,
            detail="El correo del destinatario es obligatorio para crear rutas.",
        )
    receptor = db.scalar(
        select(AppUser).where(
            func.lower(AppUser.email) == email,
            AppUser.role == "destinatario",
            AppUser.is_active.is_(True),
        )
    )
    if receptor is None:
        raise HTTPException(
            status_code=422,
            detail=(
                f"El destinatario {email} no tiene una cuenta registrada como receptor. "
                "Todos los destinatarios de una ruta deben estar registrados."
            ),
        )
    return receptor


def _route_bid_count(db: Session, route_id: UUID) -> int:
    return int(
        db.scalar(
            select(func.count())
            .select_from(ShippingRouteBid)
            .where(ShippingRouteBid.route_id == route_id)
        )
        or 0
    )


def _assert_route_editable(db: Session, route: ShippingRoute) -> None:
    status = (route.status or "").strip().upper()
    if status not in ROUTE_EDITABLE_STATUSES:
        raise HTTPException(
            status_code=409,
            detail="La ruta ya inició su operación y no admite más paradas.",
        )
    if _route_bid_count(db, route.id) > 0:
        raise HTTPException(
            status_code=409,
            detail="La ruta ya tiene pujas registradas y no admite más paradas.",
        )
    if route.carrier_id is not None:
        raise HTTPException(
            status_code=409,
            detail="La ruta ya tiene transportador asignado y no admite más paradas.",
        )


def _route_package_rows(db: Session, route_id: UUID) -> list[ShippingRoutePackage]:
    return list(
        db.scalars(
            select(ShippingRoutePackage).where(ShippingRoutePackage.route_id == route_id)
        )
    )


def _stop_package_rows(
    db: Session,
    route_id: UUID,
    recipient_id: UUID,
) -> list[ShippingRoutePackage]:
    return list(
        db.scalars(
            select(ShippingRoutePackage).where(
                ShippingRoutePackage.route_id == route_id,
                ShippingRoutePackage.recipient_id == recipient_id,
            )
        )
    )


def _stop_shipments(
    db: Session,
    route_id: UUID,
    recipient_id: UUID,
    shipment_ids: list[UUID] | None = None,
) -> tuple[list[ShippingRoutePackage], list[ShipmentRecord]]:
    package_rows = _stop_package_rows(db, route_id, recipient_id)
    if not package_rows:
        raise HTTPException(status_code=404, detail="La parada no tiene paquetes asociados")
    expected_ids = {row.shipment_id for row in package_rows}
    requested_ids = list(dict.fromkeys(shipment_ids or [row.shipment_id for row in package_rows]))
    if not set(requested_ids).issubset(expected_ids):
        raise HTTPException(
            status_code=409,
            detail="El QR incluye paquetes que no pertenecen a la parada seleccionada",
        )
    rows = [row for row in package_rows if row.shipment_id in set(requested_ids)]
    shipments = list(
        db.scalars(
            select(ShipmentRecord)
            .where(ShipmentRecord.id.in_([row.shipment_id for row in rows]))
            .with_for_update()
        )
    )
    if len(shipments) != len(rows):
        raise HTTPException(status_code=404, detail="Uno o más envíos del QR no existen")
    return rows, shipments


def _refresh_route_status(db: Session, route: ShippingRoute, now: datetime | None = None) -> None:
    statuses = [
        shipment.estado
        for shipment in db.scalars(
            select(ShipmentRecord)
            .join(ShippingRoutePackage, ShippingRoutePackage.shipment_id == ShipmentRecord.id)
            .where(ShippingRoutePackage.route_id == route.id)
        )
    ]
    if not statuses:
        return
    status = _package_status(statuses)
    if route.carrier_id is not None and status == "EN_PUJA":
        status = "PENDIENTE_RECOGIDA"
    route.status = status
    route.updated_at = now or datetime.now(timezone.utc)


def _create_package_shipment(
    db: Session,
    sender: AppUser,
    command: ShippingRouteCreateCommand,
    origin_address,
    recipient: RouteRecipientCommand,
    package,
    now: datetime,
    receptor: AppUser,
) -> ShipmentRecord:
    email = recipient.recipient_email.strip().lower()

    destination_address = validate_address_data(
        department=recipient.address.department,
        city=recipient.address.city,
        address_line=recipient.address.address_line,
        country_code=recipient.address.country_code,
    )
    window_start = package.delivery_datetime or (now + timedelta(days=1))
    window_end = package.delivery_datetime_end or window_start
    if window_start.tzinfo is None:
        window_start = window_start.replace(tzinfo=timezone.utc)
    if window_end.tzinfo is None:
        window_end = window_end.replace(tzinfo=timezone.utc)
    if window_end < window_start:
        window_end = window_start
    record = ShipmentRecord(
        id=uuid4(),
        nombre_resp_remitente=command.origin_contact.strip() or sender.name,
        empresa_remitente="",
        dir_recogida=origin_address.formatted_address,
        hora_recogida=now,
        prioridad="MISMO_DIA",
        hora_entrega_sugerida=window_start,
        dias_entrega=None,
        peso_kg=package.weight_kg,
        distancia_km=package.distancia_km,
        alto_cm=package.dimension_height_cm or Decimal("0"),
        ancho_cm=package.dimension_width_cm or Decimal("0"),
        largo_cm=package.dimension_length_cm or Decimal("0"),
        descripcion_contenido=package.description.strip(),
        naturaleza_carga=package.cargo_nature,
        nota_paquete="",
        nombre_resp_destino=recipient.recipient_name.strip(),
        empresa_destino="",
        hora_recibo_desde=window_start if package.delivery_datetime else now,
        hora_recibo_hasta=window_end,
        dir_entrega=destination_address.formatted_address,
        precio_aceptado=None,
        moneda="COP",
        estado="EN_PUJA",
        estado_paquete_entrega="",
        observacion_receptor="",
        created_at=now,
        updated_at=now,
        destinatario_id=receptor.id,
        receptor_no_registrado=False,
        tercero_nombre="",
        tercero_documento="",
        tercero_telefono="",
        tercero_parentesco="",
        remitente_id=sender.id,
        creation_fingerprint=None,
        transportador_id=None,
        transportador_preferente_id=None,
    )
    contact = ShipmentContact(
        shipment_id=record.id,
        declared_value_amount=package.declared_value,
        declared_value_currency=(package.declared_value_currency or "COP").upper(),
        origin_contact=command.origin_contact.strip(),
        origin_phone=command.origin_phone.strip(),
        destination_contact=recipient.recipient_name.strip(),
        destination_phone=recipient.recipient_phone.strip(),
        destination_email=email,
        payment_timing=command.payment_timing,
        payment_method=command.payment_method,
        payment_provider=command.payment_provider or "",
        created_at=now,
        updated_at=now,
    )
    db.add(record)
    db.flush()
    persist_shipment_address(db, record.id, ORIGIN_KIND, origin_address, now)
    persist_shipment_address(db, record.id, DESTINATION_KIND, destination_address, now)
    db.add(
        ShipmentStatusHistory(
            id=uuid4(),
            shipment_id=record.id,
            from_status=None,
            to_status="EN_PUJA",
            actor_id=sender.id,
            observation="",
            occurred_at=now,
            elapsed_seconds=0,
        )
    )
    db.add(contact)
    return record


def _append_recipient(
    db: Session,
    route: ShippingRoute,
    sender: AppUser,
    command: ShippingRouteCreateCommand,
    origin_address,
    recipient: RouteRecipientCommand,
    now: datetime,
) -> ShippingRouteRecipient:
    receptor = _resolve_registered_recipient(db, recipient)
    geofence_center: tuple[float, float] | None = None
    if settings.validate_delivery_location:
        destination_address = validate_address_data(
            department=recipient.address.department,
            city=recipient.address.city,
            address_line=recipient.address.address_line,
            country_code=recipient.address.country_code,
        )
        try:
            geocoded = geo_service.geocode_address(destination_address.formatted_address)
        except geo_service.GeoEasyError as exc:
            raise HTTPException(
                status_code=exc.status_code,
                detail=f"No se pudo crear la geocerca de entrega: {exc.detail}",
            ) from exc
        geofence_center = (geocoded.latitude, geocoded.longitude)
    position = db.scalar(
        select(func.coalesce(func.max(ShippingRouteRecipient.position), -1)).where(
            ShippingRouteRecipient.route_id == route.id
        )
    )
    position = -1 if position is None else int(position)
    stop = ShippingRouteRecipient(
        id=uuid4(),
        route_id=route.id,
        name=recipient.recipient_name.strip(),
        email=recipient.recipient_email.strip().lower(),
        phone=recipient.recipient_phone.strip(),
        department=recipient.address.department,
        city=recipient.address.city,
        address_line=recipient.address.address_line,
        position=int(position) + 1,
        created_at=now,
    )
    db.add(stop)
    db.flush()
    for index, package in enumerate(recipient.packages):
        shipment = _create_package_shipment(
            db, sender, command, origin_address, recipient, package, now, receptor
        )
        if geofence_center is not None:
            try:
                geo_service.store_shipment_geofence(
                    db,
                    shipment.id,
                    geofence_center[0],
                    geofence_center[1],
                )
            except geo_service.GeoEasyError as exc:
                raise HTTPException(
                    status_code=exc.status_code,
                    detail=f"No se pudo crear la geocerca de entrega: {exc.detail}",
                ) from exc
        db.add(
            ShippingRoutePackage(
                id=uuid4(),
                route_id=route.id,
                recipient_id=stop.id,
                shipment_id=shipment.id,
                position=index,
                created_at=now,
            )
        )
    return stop


def _serialize_route(db: Session, route: ShippingRoute) -> ShippingRouteOut:
    recipient_rows = list(
        db.scalars(
            select(ShippingRouteRecipient)
            .where(ShippingRouteRecipient.route_id == route.id)
            .order_by(ShippingRouteRecipient.position)
        )
    )
    package_rows = list(
        db.scalars(
            select(ShippingRoutePackage)
            .where(ShippingRoutePackage.route_id == route.id)
            .order_by(ShippingRoutePackage.position)
        )
    )
    shipment_ids = [row.shipment_id for row in package_rows]
    shipments = {
        shipment.id: shipment
        for shipment in db.scalars(
            select(ShipmentRecord).where(ShipmentRecord.id.in_(shipment_ids))
        )
    } if shipment_ids else {}

    all_statuses: list[str] = []
    recipients_out: list[RouteRecipientOut] = []
    for stop in recipient_rows:
        stop_packages = [row for row in package_rows if row.recipient_id == stop.id]
        packages_out: list[RoutePackageOut] = []
        statuses: list[str] = []
        for row in stop_packages:
            shipment = shipments.get(row.shipment_id)
            if shipment is None:
                continue
            statuses.append(shipment.estado)
            packages_out.append(
                RoutePackageOut(
                    id=str(row.id),
                    shipment_id=str(shipment.id),
                    shipment_code=str(shipment.id).split("-", 1)[0].upper(),
                    description=shipment.descripcion_contenido,
                    cargo_nature=shipment.naturaleza_carga,
                    weight_kg=shipment.peso_kg,
                    status=shipment.estado,
                    actual_delivery_at=shipment.hora_entrega_real,
                )
            )
        all_statuses.extend(statuses)
        stop_status = _package_status(statuses)
        if (
            route.status == "BORRADOR"
            and statuses
            and all((value or "").strip().upper() == "EN_PUJA" for value in statuses)
        ):
            stop_status = "BORRADOR"
        if (
            route.carrier_id is not None
            and statuses
            and all((value or "").strip().upper() == "EN_PUJA" for value in statuses)
        ):
            stop_status = route.status or "PENDIENTE_RECOGIDA"
        recipients_out.append(
            RouteRecipientOut(
                id=str(stop.id),
                name=stop.name,
                email=stop.email,
                phone=stop.phone,
                address=f"{stop.address_line}, {stop.city}",
                status=stop_status,
                packages=packages_out,
            )
        )

    bid_count = db.scalar(
        select(func.count())
        .select_from(ShippingRouteBid)
        .where(ShippingRouteBid.route_id == route.id)
    ) or 0

    aggregated_status = _package_status(all_statuses)
    all_packages_en_puja = bool(all_statuses) and all(
        (value or "").strip().upper() == "EN_PUJA" for value in all_statuses
    )
    route_status = (route.status or "").strip().upper()
    if route_status in {"BORRADOR", "CANCELADA"}:
        output_status = route_status
    elif route.carrier_id is not None and all_packages_en_puja:
        output_status = route.status
    else:
        output_status = aggregated_status

    return ShippingRouteOut(
        id=str(route.id),
        code=route.code,
        status=output_status,
        total_recipients=len(recipients_out),
        total_packages=sum(len(item.packages) for item in recipients_out),
        bid_count=int(bid_count),
        carrier_id=str(route.carrier_id) if route.carrier_id is not None else None,
        created_at=route.created_at,
        recipients=recipients_out,
    )


def _serialize_receiver_route(db: Session, route: ShippingRoute, receiver_id: UUID) -> ShippingRouteOut:
    full = _serialize_route(db, route)
    recipient_ids = set(
        db.scalars(
            select(ShippingRoutePackage.recipient_id)
            .join(ShipmentRecord, ShipmentRecord.id == ShippingRoutePackage.shipment_id)
            .where(
                ShippingRoutePackage.route_id == route.id,
                ShipmentRecord.destinatario_id == receiver_id,
                ShipmentRecord.deleted_at.is_(None),
            )
            .distinct()
        )
    )
    recipients = [
        recipient for recipient in full.recipients if UUID(recipient.id) in recipient_ids
    ]
    statuses = [
        pkg.status for recipient in recipients for pkg in recipient.packages
    ]
    return ShippingRouteOut(
        id=full.id,
        code=full.code,
        status=_package_status(statuses) if statuses else full.status,
        total_recipients=len(recipients),
        total_packages=sum(len(recipient.packages) for recipient in recipients),
        bid_count=full.bid_count,
        carrier_id=full.carrier_id,
        created_at=full.created_at,
        recipients=recipients,
    )


@router.get("/receiver", response_model=list[ShippingRouteOut])
def list_receiver_shipping_routes(
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    receiver_id = UUID(user.id)
    route_ids = list(
        db.scalars(
            select(ShippingRoutePackage.route_id)
            .join(ShipmentRecord, ShipmentRecord.id == ShippingRoutePackage.shipment_id)
            .where(
                ShipmentRecord.destinatario_id == receiver_id,
                ShipmentRecord.deleted_at.is_(None),
            )
            .distinct()
        )
    )
    if not route_ids:
        return []
    routes = list(
        db.scalars(
            select(ShippingRoute)
            .where(
                ShippingRoute.id.in_(route_ids),
                ShippingRoute.status.not_in(("BORRADOR", "CANCELADA")),
            )
            .order_by(ShippingRoute.created_at.desc())
        )
    )
    return [_serialize_receiver_route(db, route, receiver_id) for route in routes]


@router.post("", response_model=ShippingRouteOut, status_code=status.HTTP_201_CREATED)
def create_shipping_route(
    command: ShippingRouteCreateCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    if user.role != "remitente" and not user.is_admin:
        raise HTTPException(status_code=403, detail="Solo los remitentes pueden crear rutas")
    sender = db.get(AppUser, UUID(user.id))
    if sender is None:
        raise HTTPException(status_code=401, detail="Sesión inválida")
    if not user.is_admin:
        usage_type = (sender.usage_type or "").strip().lower()
        is_premium = int(sender.account_type_id or 1) == 2
        if usage_type != "empresarial" and not is_premium:
            raise HTTPException(
                status_code=403,
                detail=(
                    "Solo los usuarios con tipo de uso Empresarial o cuenta Premium "
                    "pueden crear rutas"
                ),
            )

    origin_address = validate_address_data(
        department=command.origin_address.department,
        city=command.origin_address.city,
        address_line=command.origin_address.address_line,
        country_code=command.origin_address.country_code,
    )
    now = datetime.now(timezone.utc)
    route_id = uuid4()
    route = ShippingRoute(
        id=route_id,
        code=_route_code(route_id),
        sender_id=sender.id,
        status="EN_PUJA" if command.publish else "BORRADOR",
        origin_contact=command.origin_contact.strip(),
        origin_phone=command.origin_phone.strip(),
        origin_department=origin_address.department,
        origin_city=origin_address.city,
        origin_address_line=origin_address.address_line,
        payment_timing=command.payment_timing,
        payment_method=command.payment_method,
        payment_provider=command.payment_provider or "",
        created_at=now,
        updated_at=now,
    )
    db.add(route)
    try:
        for recipient in command.recipients:
            _append_recipient(db, route, sender, command, origin_address, recipient, now)
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(route)
    return _serialize_route(db, route)


@router.post("/{route_id}/recipients", response_model=ShippingRouteOut)
def append_shipping_route_recipient(
    route_id: UUID,
    command: RouteRecipientCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    route = db.get(ShippingRoute, route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="La ruta no existe")
    if not user.is_admin and route.sender_id != UUID(user.id):
        raise HTTPException(status_code=403, detail="No puedes modificar esta ruta")
    _assert_route_editable(db, route)
    sender = db.get(AppUser, route.sender_id)
    if sender is None:
        raise HTTPException(status_code=409, detail="El remitente de la ruta no está disponible")

    origin_address = validate_address_data(
        department=route.origin_department,
        city=route.origin_city,
        address_line=route.origin_address_line,
        country_code="CO",
    )
    create_command = ShippingRouteCreateCommand(
        origin_contact=route.origin_contact,
        origin_phone=route.origin_phone,
        origin_address=ShipmentAddressCommand(
            country_code="CO",
            department=origin_address.department,
            city=origin_address.city,
            address_line=origin_address.address_line,
        ),
        payment_timing=route.payment_timing,
        payment_method=route.payment_method,
        payment_provider=route.payment_provider or None,
        recipients=[command],
    )
    now = datetime.now(timezone.utc)
    try:
        _append_recipient(db, route, sender, create_command, origin_address, command, now)
        route.updated_at = now
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(route)
    return _serialize_route(db, route)


@router.post("/{route_id}/publish", response_model=ShippingRouteOut)
def publish_shipping_route(
    route_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    route = db.get(ShippingRoute, route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="La ruta no existe")
    if not user.is_admin and route.sender_id != UUID(user.id):
        raise HTTPException(status_code=403, detail="Solo el remitente puede publicar esta ruta")
    if (route.status or "").strip().upper() != "BORRADOR":
        raise HTTPException(status_code=409, detail="La ruta ya fue publicada o no está en borrador")
    if not _route_package_rows(db, route.id):
        raise HTTPException(status_code=409, detail="La ruta no tiene paquetes para publicar")

    now = datetime.now(timezone.utc)
    route.status = "EN_PUJA"
    route.updated_at = now
    db.commit()
    db.refresh(route)
    return _serialize_route(db, route)


@router.post("/{route_id}/cancel", response_model=ShippingRouteOut)
def cancel_shipping_route(
    route_id: UUID,
    command: RouteCancelCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    route = db.get(ShippingRoute, route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="La ruta no existe")
    if not user.is_admin and route.sender_id != UUID(user.id):
        raise HTTPException(status_code=403, detail="Solo el remitente puede cancelar esta ruta")

    user_id = UUID(user.id)
    package_rows = _route_package_rows(db, route.id)
    shipment_ids = [row.shipment_id for row in package_rows]
    shipments = list(
        db.scalars(
            select(ShipmentRecord)
            .where(ShipmentRecord.id.in_(shipment_ids))
            .with_for_update()
        )
    ) if shipment_ids else []
    if not shipments:
        raise HTTPException(status_code=404, detail="La ruta no tiene envíos asociados")
    if any(
        shipment.estado not in ("EN_PUJA", "PENDIENTE_RECOGIDA")
        or shipment.hora_recogida_real is not None
        for shipment in shipments
    ):
        raise HTTPException(
            status_code=409,
            detail="Solo se cancela una ruta antes de la recogida y sin paquetes en tránsito.",
        )

    now = datetime.now(timezone.utc)
    reason = command.reason.strip() or "Ruta cancelada por el remitente"
    for bid in db.scalars(
        select(ShippingRouteBid).where(ShippingRouteBid.route_id == route.id)
    ):
        if bid.status in {"OFRECIDA", "ACEPTADA"}:
            bid.status = "CANCELADA"
            bid.updated_at = now
    for shipment in shipments:
        _record_status_transition(
            db,
            shipment,
            "CANCELADA",
            user_id,
            now,
            observation=reason,
            operation="route_cancel",
        )
        shipment.transportador_id = None
        shipment.transportador_preferente_id = None
        shipment.transportador_preferente_expira_at = None
        shipment.precio_aceptado = None
        shipment.updated_at = now

    route.carrier_id = None
    route.status = "CANCELADA"
    route.updated_at = now
    db.commit()
    db.refresh(route)
    return _serialize_route(db, route)


@router.post("/{route_id}/release", response_model=ShippingRouteOut)
def release_shipping_route(
    route_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    route = db.get(ShippingRoute, route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="La ruta no existe")
    if not user.is_admin and route.sender_id != UUID(user.id):
        raise HTTPException(status_code=403, detail="Solo el remitente puede liberar esta ruta")
    if (route.status or "").strip().upper() != "PENDIENTE_RECOGIDA":
        raise HTTPException(
            status_code=409,
            detail="Solo se libera una ruta pendiente de recogida.",
        )

    user_id = UUID(user.id)
    package_rows = _route_package_rows(db, route.id)
    shipment_ids = [row.shipment_id for row in package_rows]
    shipments = list(
        db.scalars(
            select(ShipmentRecord)
            .where(ShipmentRecord.id.in_(shipment_ids))
            .with_for_update()
        )
    ) if shipment_ids else []
    if not shipments:
        raise HTTPException(status_code=404, detail="La ruta no tiene envíos asociados")
    if any(
        shipment.estado != "PENDIENTE_RECOGIDA"
        or shipment.hora_recogida_real is not None
        for shipment in shipments
    ):
        raise HTTPException(
            status_code=409,
            detail="No se puede liberar la ruta porque ya hay paquetes recogidos o en tránsito.",
        )

    now = datetime.now(timezone.utc)
    for bid in db.scalars(
        select(ShippingRouteBid).where(
            ShippingRouteBid.route_id == route.id,
            ShippingRouteBid.status == "ACEPTADA",
        )
    ):
        bid.status = "LIBERADA"
        bid.updated_at = now
    for shipment in shipments:
        _record_status_transition(
            db,
            shipment,
            "EN_PUJA",
            user_id,
            now,
            observation="Asignación liberada por el remitente",
            operation="route_release",
        )
        shipment.transportador_id = None
        shipment.transportador_preferente_id = None
        shipment.transportador_preferente_expira_at = None
        shipment.precio_aceptado = None
        shipment.updated_at = now

    route.carrier_id = None
    route.status = "EN_PUJA"
    route.updated_at = now
    db.commit()
    db.refresh(route)
    return _serialize_route(db, route)


@router.post("/{route_id}/recipients/{recipient_id}/close", response_model=ShippingRouteOut)
def close_shipping_route_recipient(
    route_id: UUID,
    recipient_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    route = db.get(ShippingRoute, route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="La ruta no existe")
    if not user.is_admin and route.sender_id != UUID(user.id):
        raise HTTPException(status_code=403, detail="Solo el remitente puede cerrar la parada")
    recipient = db.get(ShippingRouteRecipient, recipient_id)
    if recipient is None or recipient.route_id != route.id:
        raise HTTPException(status_code=404, detail="La parada no pertenece a la ruta")

    _, shipments = _stop_shipments(db, route.id, recipient.id)
    if any(
        shipment.estado not in ("ENTREGADO", "DEVOLUCION_RECIBIDA", "CERRADO")
        for shipment in shipments
    ):
        raise HTTPException(
            status_code=409,
            detail="Solo se cierra una parada entregada o con devolución recibida.",
        )

    user_id = UUID(user.id)
    now = datetime.now(timezone.utc)
    for shipment in shipments:
        if shipment.estado == "CERRADO":
            continue
        _record_status_transition(
            db,
            shipment,
            "CERRADO",
            user_id,
            now,
            observation="Parada cerrada por el remitente",
            operation="route_close",
        )
        shipment.updated_at = now
    _refresh_route_status(db, route, now)
    db.commit()
    db.refresh(route)
    return _serialize_route(db, route)


@router.post(
    "/{route_id}/recipients/{recipient_id}/pickup-qr",
    response_model=PickupQrTokenOut,
)
def issue_group_pickup_qr(
    route_id: UUID,
    recipient_id: UUID,
    command: RoutePickupQrCommand | None = None,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    route = db.get(ShippingRoute, route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="La ruta no existe")
    recipient = db.get(ShippingRouteRecipient, recipient_id)
    if recipient is None or recipient.route_id != route.id:
        raise HTTPException(status_code=404, detail="La parada no pertenece a la ruta")
    user_id = UUID(user.id)
    if not user.is_admin and route.sender_id != user_id:
        raise HTTPException(
            status_code=403,
            detail="Solo el remitente puede emitir el QR de recogida de la parada",
        )
    if (route.status or "").upper() != "PENDIENTE_RECOGIDA":
        raise HTTPException(
            status_code=409,
            detail="La ruta no está pendiente de recogida",
        )
    requested_ids = list(dict.fromkeys(command.shipment_ids)) if command and command.shipment_ids else None
    _, stop_shipments = _stop_shipments(db, route.id, recipient.id, requested_ids)
    if not stop_shipments:
        raise HTTPException(status_code=409, detail="Selecciona al menos un paquete de la parada")
    for shipment in stop_shipments:
        if (shipment.estado or "").strip().upper() != "PENDIENTE_RECOGIDA":
            code = str(shipment.id).split("-", 1)[0].upper()
            raise HTTPException(
                status_code=409,
                detail=f"El paquete {code} no está pendiente de recogida",
            )
        ensure_pickup_evidence(db, shipment)

    now = datetime.now(timezone.utc)
    token, token_hash, issued_at, expires_at = issue_qr_token(now=now)
    recipient.pickup_qr_token_hash = token_hash
    recipient.pickup_qr_expires_at = expires_at
    recipient.pickup_qr_used_at = None
    db.commit()
    return PickupQrTokenOut(
        token=token,
        issued_at=issued_at,
        expires_at=expires_at,
        route_id=str(route.id),
        recipient_id=str(recipient.id),
    )


@router.post(
    "/{route_id}/recipients/{recipient_id}/return-qr",
    response_model=RouteReturnQrOut,
)
def generate_group_return_qr(
    route_id: UUID,
    recipient_id: UUID,
    command: RouteReturnQrCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    route = db.get(ShippingRoute, route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="La ruta no existe")
    recipient = db.get(ShippingRouteRecipient, recipient_id)
    if recipient is None or recipient.route_id != route.id:
        raise HTTPException(status_code=404, detail="La parada no pertenece a la ruta")

    _, shipments = _stop_shipments(db, route.id, recipient.id, command.shipment_ids)
    user_id = UUID(user.id)
    if not user.is_admin and any(shipment.destinatario_id != user_id for shipment in shipments):
        raise HTTPException(
            status_code=403,
            detail="Solo el destinatario de los paquetes puede generar el QR de devolución",
        )
    if any(shipment.estado != "DEVOLUCION" for shipment in shipments):
        raise HTTPException(
            status_code=409,
            detail="Todos los paquetes de la parada deben estar en devolución.",
        )

    shipment_ids = [shipment.id for shipment in shipments]
    return_records = list(
        db.scalars(
            select(ShipmentReturn)
            .where(ShipmentReturn.shipment_id.in_(shipment_ids))
            .with_for_update()
        )
    )
    if len(return_records) != len(shipments):
        raise HTTPException(
            status_code=409,
            detail="Uno o más paquetes no tienen un registro de devolución",
        )

    now = datetime.now(timezone.utc)
    token, token_hash, issued_at, expires_at = issue_qr_token(now=now)
    for record in return_records:
        record.qr_generated_at = now
        record.return_qr_token_hash = token_hash
        record.return_qr_expires_at = expires_at
        record.return_qr_used_at = None
        record.qr_latitude = Decimal(str(command.latitude))
        record.qr_longitude = Decimal(str(command.longitude))
        record.qr_accuracy_m = (
            Decimal(str(command.accuracy_m)) if command.accuracy_m is not None else None
        )
    for shipment in shipments:
        shipment.updated_at = now

    payload = json.dumps(
        {
            "tipo": "EC1_DEVOLUCION_GRUPAL",
            "ruta": {"id": str(route.id), "codigo": route.code},
            "parada": {"id": str(recipient.id), "nombre": recipient.name},
            "envios": [
                {"id": str(shipment.id), "codigo": str(shipment.id).split("-", 1)[0].upper()}
                for shipment in shipments
            ],
            "fecha": now.isoformat(),
            "token": token,
            "ubicacion": {
                "lat": command.latitude,
                "lng": command.longitude,
                "precision": command.accuracy_m,
            },
            "receptor": {"nombre": recipient.name},
        },
        ensure_ascii=False,
        separators=(",", ":"),
    )
    _refresh_route_status(db, route, now)
    db.commit()

    return RouteReturnQrOut(
        route_id=str(route.id),
        route_code=route.code,
        recipient_id=str(recipient.id),
        recipient_name=recipient.name,
        shipment_ids=[str(shipment.id) for shipment in shipments],
        status="DEVOLUCION",
        generated_at=issued_at,
        latitude=command.latitude,
        longitude=command.longitude,
        accuracy_m=command.accuracy_m,
        payload=payload,
        token=token,
    )


@router.post(
    "/{route_id}/recipients/{recipient_id}/return-accept",
    response_model=ShippingRouteOut,
)
def accept_group_return(
    route_id: UUID,
    recipient_id: UUID,
    command: RouteReturnActionCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    route = db.get(ShippingRoute, route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="La ruta no existe")
    recipient = db.get(ShippingRouteRecipient, recipient_id)
    if recipient is None or recipient.route_id != route.id:
        raise HTTPException(status_code=404, detail="La parada no pertenece a la ruta")
    user_id = UUID(user.id)
    if user.role != "transportista" and not user.is_admin:
        raise HTTPException(
            status_code=403,
            detail="Solo el transportador puede aceptar una devolución",
        )
    if not user.is_admin and route.carrier_id != user_id:
        raise HTTPException(
            status_code=403,
            detail="Solo el transportador asignado puede aceptar la devolución",
        )

    _, shipments = _stop_shipments(db, route.id, recipient.id, command.shipment_ids)
    shipment_ids = [shipment.id for shipment in shipments]
    return_records = list(
        db.scalars(
            select(ShipmentReturn)
            .where(ShipmentReturn.shipment_id.in_(shipment_ids))
            .with_for_update()
        )
    )
    if len(return_records) != len(shipments):
        raise HTTPException(
            status_code=409,
            detail="Uno o más paquetes no tienen un registro de devolución",
        )
    if all(
        shipment.estado == "DEVOLUCION_EN_TRANSITO"
        and record.accepted_at is not None
        for shipment, record in zip(shipments, return_records, strict=True)
    ):
        return _serialize_route(db, route)
    if any(shipment.estado != "DEVOLUCION" for shipment in shipments):
        raise HTTPException(
            status_code=409,
            detail="Todos los paquetes de la parada deben estar pendientes de devolución.",
        )
    if any(record.qr_generated_at is None for record in return_records):
        raise HTTPException(
            status_code=409,
            detail="El receptor aún no ha generado el QR de devolución",
        )
    for record in return_records:
        ensure_qr_token(
            token=command.token,
            stored_hash=record.return_qr_token_hash,
            expires_at=record.return_qr_expires_at,
            used_at=record.return_qr_used_at,
            label="QR de devolución grupal",
        )

    now = datetime.now(timezone.utc)
    for shipment, record in zip(shipments, return_records, strict=True):
        record.return_qr_used_at = now
        record.accepted_at = now
        record.carrier_id = user_id
        _record_status_transition(
            db,
            shipment,
            "DEVOLUCION_EN_TRANSITO",
            user_id,
            now,
            observation="Devolución grupal aceptada por el transportador",
            operation="route_return_accept",
        )
        shipment.updated_at = now
    _refresh_route_status(db, route, now)
    db.commit()
    db.refresh(route)
    return _serialize_route(db, route)


@router.post(
    "/{route_id}/recipients/{recipient_id}/return-delivery-qr",
    response_model=RouteReturnQrOut,
)
def generate_group_return_delivery_qr(
    route_id: UUID,
    recipient_id: UUID,
    command: RouteReturnQrCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    route = db.get(ShippingRoute, route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="La ruta no existe")
    recipient = db.get(ShippingRouteRecipient, recipient_id)
    if recipient is None or recipient.route_id != route.id:
        raise HTTPException(status_code=404, detail="La parada no pertenece a la ruta")
    user_id = UUID(user.id)
    if user.role != "transportista" and not user.is_admin:
        raise HTTPException(
            status_code=403,
            detail="Solo el transportador puede generar el QR de entrega de devolución",
        )
    if not user.is_admin and route.carrier_id != user_id:
        raise HTTPException(
            status_code=403,
            detail="Solo el transportador asignado puede generar el QR de entrega de devolución",
        )

    _, shipments = _stop_shipments(db, route.id, recipient.id, command.shipment_ids)
    if any(shipment.estado != "DEVOLUCION_EN_TRANSITO" for shipment in shipments):
        raise HTTPException(
            status_code=409,
            detail="Todos los paquetes de la parada deben estar en tránsito de devolución.",
        )
    shipment_ids = [shipment.id for shipment in shipments]
    return_records = list(
        db.scalars(
            select(ShipmentReturn)
            .where(ShipmentReturn.shipment_id.in_(shipment_ids))
            .with_for_update()
        )
    )
    if len(return_records) != len(shipments) or any(
        record.accepted_at is None for record in return_records
    ):
        raise HTTPException(
            status_code=409,
            detail="La devolución aún no ha sido aceptada por el transportador",
        )

    now = datetime.now(timezone.utc)
    token, token_hash, issued_at, expires_at = issue_qr_token(now=now)
    for record in return_records:
        record.delivery_qr_generated_at = now
        record.return_delivery_qr_token_hash = token_hash
        record.return_delivery_qr_expires_at = expires_at
        record.return_delivery_qr_used_at = None
        record.delivery_qr_latitude = Decimal(str(command.latitude))
        record.delivery_qr_longitude = Decimal(str(command.longitude))
        record.delivery_qr_accuracy_m = (
            Decimal(str(command.accuracy_m)) if command.accuracy_m is not None else None
        )
    for shipment in shipments:
        shipment.updated_at = now

    payload = json.dumps(
        {
            "tipo": "EC1_DEVOLUCION_ENTREGA_GRUPAL",
            "ruta": {"id": str(route.id), "codigo": route.code},
            "parada": {"id": str(recipient.id), "nombre": recipient.name},
            "envios": [
                {"id": str(shipment.id), "codigo": str(shipment.id).split("-", 1)[0].upper()}
                for shipment in shipments
            ],
            "fecha": now.isoformat(),
            "token": token,
            "ubicacion": {
                "lat": command.latitude,
                "lng": command.longitude,
                "precision": command.accuracy_m,
            },
            "transportador": {"id": str(user_id), "nombre": user.name},
        },
        ensure_ascii=False,
        separators=(",", ":"),
    )
    _refresh_route_status(db, route, now)
    db.commit()

    return RouteReturnQrOut(
        route_id=str(route.id),
        route_code=route.code,
        recipient_id=str(recipient.id),
        recipient_name=recipient.name,
        shipment_ids=[str(shipment.id) for shipment in shipments],
        status="DEVOLUCION_EN_TRANSITO",
        generated_at=issued_at,
        latitude=command.latitude,
        longitude=command.longitude,
        accuracy_m=command.accuracy_m,
        payload=payload,
        token=token,
    )


@router.post(
    "/{route_id}/recipients/{recipient_id}/return-receive",
    response_model=ShippingRouteOut,
)
def receive_group_return(
    route_id: UUID,
    recipient_id: UUID,
    command: RouteReturnActionCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    route = db.get(ShippingRoute, route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="La ruta no existe")
    recipient = db.get(ShippingRouteRecipient, recipient_id)
    if recipient is None or recipient.route_id != route.id:
        raise HTTPException(status_code=404, detail="La parada no pertenece a la ruta")
    user_id = UUID(user.id)
    if not user.is_admin and route.sender_id != user_id:
        raise HTTPException(
            status_code=403,
            detail="Solo el remitente puede recibir la devolución",
        )

    _, shipments = _stop_shipments(db, route.id, recipient.id, command.shipment_ids)
    shipment_ids = [shipment.id for shipment in shipments]
    return_records = list(
        db.scalars(
            select(ShipmentReturn)
            .where(ShipmentReturn.shipment_id.in_(shipment_ids))
            .with_for_update()
        )
    )
    if len(return_records) != len(shipments):
        raise HTTPException(
            status_code=409,
            detail="Uno o más paquetes no tienen un registro de devolución",
        )
    if all(
        shipment.estado == "DEVOLUCION_RECIBIDA" and record.received_at is not None
        for shipment, record in zip(shipments, return_records, strict=True)
    ):
        return _serialize_route(db, route)
    if any(shipment.estado != "DEVOLUCION_EN_TRANSITO" for shipment in shipments):
        raise HTTPException(
            status_code=409,
            detail="Todos los paquetes de la parada deben estar en tránsito de devolución.",
        )
    if any(record.delivery_qr_generated_at is None for record in return_records):
        raise HTTPException(
            status_code=409,
            detail="El transportador aún no ha generado el QR de entrega de la devolución",
        )
    for record in return_records:
        ensure_qr_token(
            token=command.token,
            stored_hash=record.return_delivery_qr_token_hash,
            expires_at=record.return_delivery_qr_expires_at,
            used_at=record.return_delivery_qr_used_at,
            label="QR de entrega de devolución grupal",
        )

    now = datetime.now(timezone.utc)
    for shipment, record in zip(shipments, return_records, strict=True):
        record.return_delivery_qr_used_at = now
        record.received_at = now
        record.received_by = user_id
        _record_status_transition(
            db,
            shipment,
            "DEVOLUCION_RECIBIDA",
            user_id,
            now,
            observation="Devolución grupal recibida por el remitente",
            operation="route_return_received",
        )
        shipment.updated_at = now
    _refresh_route_status(db, route, now)
    db.commit()
    db.refresh(route)
    return _serialize_route(db, route)


@router.get("", response_model=list[ShippingRouteOut])
def list_shipping_routes(
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    statement = select(ShippingRoute).order_by(ShippingRoute.created_at.desc())
    if not user.is_admin:
        statement = statement.where(ShippingRoute.sender_id == UUID(user.id))
    routes = list(db.scalars(statement))
    return [_serialize_route(db, route) for route in routes]


PROJECT_ROOT = Path(__file__).resolve().parents[3]


def _dedupe_receipt_attachments(records: list[ShipmentAttachment]) -> list[ShipmentAttachment]:
    """Evita repetir la misma firma/foto cuando se capturó una vez para varios paquetes."""
    unique: list[ShipmentAttachment] = []
    seen: set[tuple] = set()
    for record in records:
        if record.kind not in {"firma", "foto"}:
            unique.append(record)
            continue
        digest = None
        try:
            file_path = (PROJECT_ROOT / record.file_path).resolve()
            if file_path.is_relative_to(PROJECT_ROOT) and file_path.is_file():
                digest = hashlib.sha256(file_path.read_bytes()).hexdigest()
        except OSError:
            digest = None
        key = (
            ("content", record.kind, digest)
            if digest
            else ("meta", record.kind, record.original_name, record.size_bytes, record.content_type)
        )
        if key in seen:
            continue
        seen.add(key)
        unique.append(record)
    return unique


def _load_route_receipt(
    db: Session,
    route_id: UUID,
    recipient_id: UUID,
    user: AuthenticatedUser,
) -> RouteReceiptOut:
    route = db.get(ShippingRoute, route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="La ruta no existe")
    recipient = db.get(ShippingRouteRecipient, recipient_id)
    if recipient is None or recipient.route_id != route.id:
        raise HTTPException(status_code=404, detail="La parada no pertenece a la ruta")

    package_rows = list(
        db.scalars(
            select(ShippingRoutePackage).where(
                ShippingRoutePackage.route_id == route.id,
                ShippingRoutePackage.recipient_id == recipient.id,
            )
        )
    )
    shipments = list(
        db.scalars(
            select(ShipmentRecord).where(
                ShipmentRecord.id.in_([row.shipment_id for row in package_rows])
            )
        )
    ) if package_rows else []
    if not shipments:
        raise HTTPException(status_code=404, detail="La parada no tiene paquetes asociados")

    user_id = UUID(user.id)
    allowed = (
        user.is_admin
        or route.sender_id == user_id
        or route.carrier_id == user_id
        or any(shipment.destinatario_id == user_id for shipment in shipments)
    )
    if not allowed:
        raise HTTPException(status_code=403, detail="No tienes acceso al recibo de esta parada")

    sender = db.get(AppUser, route.sender_id)
    carrier = db.get(AppUser, route.carrier_id) if route.carrier_id is not None else None
    attachment_records = list(
        db.scalars(
            select(ShipmentAttachment)
            .where(ShipmentAttachment.shipment_id.in_([shipment.id for shipment in shipments]))
            .order_by(ShipmentAttachment.created_at.asc(), ShipmentAttachment.id.asc())
        )
    )
    attachment_records = _dedupe_receipt_attachments(attachment_records)
    delivered_dates = [
        shipment.hora_entrega_real for shipment in shipments if shipment.hora_entrega_real is not None
    ]
    return RouteReceiptOut(
        route_id=str(route.id),
        route_code=route.code,
        recipient_id=str(recipient.id),
        recipient_name=recipient.name,
        recipient_email=recipient.email,
        recipient_phone=recipient.phone,
        address=f"{recipient.address_line}, {recipient.city}",
        status=_package_status([shipment.estado for shipment in shipments]),
        sender_name=sender.name if sender is not None else route.origin_contact,
        carrier_name=carrier.name if carrier is not None else "",
        delivered_at=max(delivered_dates) if delivered_dates else None,
        total_packages=len(shipments),
        total_weight_kg=sum((shipment.peso_kg for shipment in shipments), Decimal("0")),
        packages=[
            RouteReceiptPackageOut(
                id=str(shipment.id),
                code=str(shipment.id).split("-", 1)[0].upper(),
                description=shipment.descripcion_contenido,
                weight_kg=shipment.peso_kg,
                status=shipment.estado,
                delivered_at=shipment.hora_entrega_real,
            )
            for shipment in sorted(shipments, key=lambda item: str(item.id))
        ],
        attachments=[
            ShipmentAttachmentOut(
                id=record.id,
                shipment_id=record.shipment_id,
                kind=record.kind,
                original_name=record.original_name,
                stored_name=record.stored_name,
                file_path=record.file_path,
                content_type=record.content_type or "",
                document_number=record.document_number or "",
                physical_document=bool(record.physical_document),
                size_bytes=record.size_bytes,
                created_at=record.created_at,
            )
            for record in attachment_records
        ],
    )


@router.get("/{route_id}/recipients/{recipient_id}/receipt", response_model=RouteReceiptOut)
def get_route_receipt(
    route_id: UUID,
    recipient_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    return _load_route_receipt(db, route_id, recipient_id, user)


@router.get("/{route_id}/recipients/{recipient_id}/receipt.pdf")
def download_route_receipt(
    route_id: UUID,
    recipient_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    receipt = _load_route_receipt(db, route_id, recipient_id, user)
    try:
        content = build_route_receipt_pdf(receipt)
    except Exception as exc:  # pragma: no cover - defensa ante errores de PDF
        raise HTTPException(status_code=500, detail="No fue posible generar el recibo en PDF") from exc
    return Response(
        content=content,
        media_type="application/pdf",
        headers={
            "Content-Disposition": (
                f'attachment; filename="recibo_{receipt.route_code}_'
                f'{receipt.recipient_id.split("-", 1)[0].upper()}.pdf"'
            )
        },
    )


@router.get("/{route_id}/bids", response_model=list[RouteBidOut])
def list_shipping_route_bids(
    route_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    route = db.get(ShippingRoute, route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="La ruta no existe")
    if not user.is_admin and route.sender_id != UUID(user.id):
        raise HTTPException(status_code=403, detail="Solo el remitente puede ver las pujas de la ruta")

    bids = list(
        db.scalars(
            select(ShippingRouteBid)
            .where(ShippingRouteBid.route_id == route.id)
            .order_by(ShippingRouteBid.total_amount.asc(), ShippingRouteBid.created_at.asc())
        )
    )
    if not bids:
        return []

    names = {
        stop.id: stop.name
        for stop in db.scalars(
            select(ShippingRouteRecipient).where(ShippingRouteRecipient.route_id == route.id)
        )
    }
    carrier_ids = {bid.carrier_id for bid in bids}
    carriers = {
        carrier.id: carrier.name
        for carrier in db.scalars(select(AppUser).where(AppUser.id.in_(carrier_ids)))
    }
    return [
        _serialize_bid(db, bid, names, carriers.get(bid.carrier_id, "Transportador"))
        for bid in bids
    ]

def _serialize_bid(
    db: Session,
    bid: ShippingRouteBid,
    names: dict[UUID, str],
    carrier_name: str = "",
) -> RouteBidOut:
    trip_deliveries: list[RouteBidTripOut] = []
    for delivery in bid.trip_deliveries:
        package = db.get(ShippingRoutePackage, delivery.package_id)
        shipment = db.get(ShipmentRecord, package.shipment_id) if package is not None else None
        recipient = (
            db.get(ShippingRouteRecipient, package.recipient_id)
            if package is not None
            else None
        )
        trip_deliveries.append(
            RouteBidTripOut(
                package_id=str(delivery.package_id),
                package_code=(
                    str(shipment.id).split("-", 1)[0].upper()
                    if shipment is not None
                    else ""
                ),
                shipment_id=str(package.shipment_id) if package is not None else "",
                description=shipment.descripcion_contenido if shipment is not None else "",
                recipient_name=(
                    recipient.name
                    if recipient is not None
                    else (
                        names.get(package.recipient_id, "Destinatario")
                        if package is not None
                        else "Destinatario"
                    )
                ),
                amount=delivery.amount,
            )
        )

    return RouteBidOut(
        id=str(bid.id),
        route_id=str(bid.route_id),
        carrier_id=str(bid.carrier_id),
        carrier_name=carrier_name,
        total_amount=bid.total_amount,
        currency=bid.currency,
        status=bid.status,
        note=bid.note,
        created_at=bid.created_at,
        deliveries=[
            RouteBidDeliveryOut(
                recipient_id=str(delivery.recipient_id),
                recipient_name=names.get(delivery.recipient_id, "Destinatario"),
                amount=delivery.amount,
            )
            for delivery in bid.deliveries
        ],
        trips=trip_deliveries,
    )


@router.get("/available", response_model=list[AvailableShippingRouteOut])
def list_available_shipping_routes(
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    if user.role != "transportista" and not user.is_admin:
        raise HTTPException(status_code=403, detail="Solo los transportistas pueden pujar por rutas")
    user_id = UUID(user.id)
    if carrier_bids_blocked(db, user_id):
        return []
    routes = list(
        db.scalars(
            select(ShippingRoute)
            .where(
                ShippingRoute.status == "EN_PUJA",
                ShippingRoute.sender_id != user_id,
                ~_route_sender_matches_email(user.email),
            )
            .order_by(ShippingRoute.created_at.desc())
        )
    )
    if not routes:
        return []

    route_ids = [route.id for route in routes]
    bids = {
        bid.route_id: bid
        for bid in db.scalars(
            select(ShippingRouteBid).where(
                ShippingRouteBid.carrier_id == user_id,
                ShippingRouteBid.route_id.in_(route_ids),
            )
        )
    }

    result: list[AvailableShippingRouteOut] = []
    for route in routes:
        base = _serialize_route(db, route)
        names = {
            stop.id: stop.name
            for stop in db.scalars(
                select(ShippingRouteRecipient).where(ShippingRouteRecipient.route_id == route.id)
            )
        }
        bid = bids.get(route.id)
        result.append(
            AvailableShippingRouteOut(
                **base.model_dump(),
                my_bid=_serialize_bid(db, bid, names, user.name) if bid is not None else None,
            )
        )
    return result


@router.post("/{route_id}/bids", response_model=RouteBidOut, status_code=status.HTTP_201_CREATED)
def place_shipping_route_bid(
    route_id: UUID,
    command: RouteBidCreateCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    if user.role != "transportista" and not user.is_admin:
        raise HTTPException(status_code=403, detail="Solo los transportistas pueden pujar por rutas")
    route = db.get(ShippingRoute, route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="La ruta no existe")
    carrier_id = UUID(user.id)
    if carrier_bids_blocked(db, carrier_id):
        raise HTTPException(status_code=403, detail=CARRIER_BIDS_BLOCKED_DETAIL)
    if not user.is_admin and (
        route.sender_id == carrier_id or _route_sender_shares_email(db, route, user.email)
    ):
        raise HTTPException(status_code=409, detail="No puedes pujar por tu propia ruta")
    if (route.status or "").upper() != "EN_PUJA":
        raise HTTPException(status_code=409, detail="La ruta ya no está disponible para pujar")

    recipients = list(
        db.scalars(
            select(ShippingRouteRecipient).where(ShippingRouteRecipient.route_id == route.id)
        )
    )
    names = {stop.id: stop.name for stop in recipients}

    trip_items = command.trips or []
    delivery_items = command.deliveries or []
    if trip_items:
        packages = list(
            db.scalars(
                select(ShippingRoutePackage).where(ShippingRoutePackage.route_id == route.id)
            )
        )
        expected_packages = {package.id for package in packages}
        received_packages = [item.package_id for item in trip_items]
        if len(received_packages) != len(set(received_packages)):
            raise HTTPException(status_code=422, detail="Cada viaje debe tener un único valor")
        if set(received_packages) != expected_packages:
            raise HTTPException(
                status_code=422,
                detail="Debes presupuestar el flete de todos los viajes de la ruta",
            )
        total = sum((item.amount for item in trip_items), Decimal("0"))
    else:
        expected = set(names)
        received = [item.recipient_id for item in delivery_items]
        if len(received) != len(set(received)):
            raise HTTPException(status_code=422, detail="Cada destinatario debe tener un único valor")
        if set(received) != expected:
            raise HTTPException(
                status_code=422,
                detail="Debes presupuestar el flete de todos los destinatarios de la ruta",
            )
        total = sum((item.amount for item in delivery_items), Decimal("0"))

    now = datetime.now(timezone.utc)
    bid = db.scalar(
        select(ShippingRouteBid).where(
            ShippingRouteBid.route_id == route.id,
            ShippingRouteBid.carrier_id == carrier_id,
        )
    )
    if bid is None:
        bid = ShippingRouteBid(
            id=uuid4(),
            route_id=route.id,
            carrier_id=carrier_id,
            total_amount=total,
            currency=(command.currency or "COP").upper(),
            status="OFRECIDA",
            note=command.note.strip(),
            created_at=now,
            updated_at=now,
        )
        db.add(bid)
    else:
        for delivery in list(bid.deliveries):
            db.delete(delivery)
        for trip in list(bid.trip_deliveries):
            db.delete(trip)
        bid.total_amount = total
        bid.currency = (command.currency or "COP").upper()
        bid.status = "OFRECIDA"
        bid.note = command.note.strip()
        bid.updated_at = now

    db.flush()
    if trip_items:
        for item in trip_items:
            db.add(
                ShippingRouteBidTrip(
                    id=uuid4(),
                    bid_id=bid.id,
                    package_id=item.package_id,
                    amount=item.amount,
                )
            )
    else:
        for item in delivery_items:
            db.add(
                ShippingRouteBidDelivery(
                    id=uuid4(),
                    bid_id=bid.id,
                    recipient_id=item.recipient_id,
                    amount=item.amount,
                )
            )
    db.commit()
    db.refresh(bid)
    return _serialize_bid(db, bid, names, user.name)

@router.get("/assigned", response_model=list[AvailableShippingRouteOut])
def list_assigned_shipping_routes(
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    if user.role != "transportista" and not user.is_admin:
        raise HTTPException(status_code=403, detail="Solo los transportistas tienen rutas asignadas")
    user_id = UUID(user.id)
    routes = list(
        db.scalars(
            select(ShippingRoute)
            .where(
                ShippingRoute.carrier_id == user_id,
                ~_route_sender_matches_email(user.email),
            )
            .order_by(ShippingRoute.created_at.desc())
        )
    )
    if not routes:
        return []

    route_ids = [route.id for route in routes]
    bids = {
        bid.route_id: bid
        for bid in db.scalars(
            select(ShippingRouteBid).where(
                ShippingRouteBid.carrier_id == user_id,
                ShippingRouteBid.route_id.in_(route_ids),
                ShippingRouteBid.status == "ACEPTADA",
            )
        )
    }

    result: list[AvailableShippingRouteOut] = []
    for route in routes:
        base = _serialize_route(db, route)
        names = {
            stop.id: stop.name
            for stop in db.scalars(
                select(ShippingRouteRecipient).where(ShippingRouteRecipient.route_id == route.id)
            )
        }
        bid = bids.get(route.id)
        result.append(
            AvailableShippingRouteOut(
                **base.model_dump(),
                my_bid=_serialize_bid(db, bid, names, user.name) if bid is not None else None,
            )
        )
    return result


@router.post("/{route_id}/bids/{bid_id}/accept", response_model=RouteBidOut)
def accept_shipping_route_bid(
    route_id: UUID,
    bid_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    route = db.get(ShippingRoute, route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="La ruta no existe")
    if not user.is_admin and route.sender_id != UUID(user.id):
        raise HTTPException(status_code=403, detail="Solo el remitente puede aceptar pujas de la ruta")
    if (route.status or "").upper() != "EN_PUJA":
        raise HTTPException(status_code=409, detail="La ruta ya no está disponible para aceptar pujas")

    bid = db.get(ShippingRouteBid, bid_id)
    if bid is None or bid.route_id != route.id:
        raise HTTPException(status_code=404, detail="La puja no existe para esta ruta")
    if bid.status != "OFRECIDA":
        raise HTTPException(status_code=409, detail="La puja ya no está vigente")
    carrier = db.get(AppUser, bid.carrier_id)
    if not user.is_admin and carrier is not None and _route_sender_shares_email(
        db, route, carrier.email
    ):
        raise HTTPException(status_code=409, detail="No puedes transportar tu propia ruta")

    now = datetime.now(timezone.utc)
    for other in db.scalars(
        select(ShippingRouteBid).where(
            ShippingRouteBid.route_id == route.id,
            ShippingRouteBid.id != bid.id,
        )
    ):
        other.status = "RECHAZADA"
        other.updated_at = now

    bid.status = "ACEPTADA"
    bid.updated_at = now
    route.carrier_id = bid.carrier_id
    route.status = "PENDIENTE_RECOGIDA"
    route.updated_at = now

    package_rows = list(
        db.scalars(
            select(ShippingRoutePackage).where(ShippingRoutePackage.route_id == route.id)
        )
    )
    shipment_ids = [row.shipment_id for row in package_rows]
    shipments = {
        shipment.id: shipment
        for shipment in db.scalars(
            select(ShipmentRecord).where(ShipmentRecord.id.in_(shipment_ids))
        )
    } if shipment_ids else {}
    trip_amounts = {
        trip.package_id: trip.amount
        for trip in bid.trip_deliveries
    }
    delivery_amounts = {
        delivery.recipient_id: delivery.amount
        for delivery in bid.deliveries
    }
    packages_by_recipient: dict[UUID, list[ShippingRoutePackage]] = {}
    for row in package_rows:
        packages_by_recipient.setdefault(row.recipient_id, []).append(row)
    delivery_package_amounts: dict[UUID, Decimal] = {}
    for recipient_id, rows in packages_by_recipient.items():
        amount = delivery_amounts.get(recipient_id)
        if amount is None:
            continue
        total_cents = int((amount * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
        base_cents, remainder = divmod(total_cents, len(rows))
        for index, row in enumerate(rows):
            share_cents = base_cents + (1 if index < remainder else 0)
            delivery_package_amounts[row.id] = Decimal(share_cents) / Decimal("100")

    for row in package_rows:
        shipment = shipments.get(row.shipment_id)
        if shipment is None:
            continue
        if (shipment.estado or "").upper() == "EN_PUJA":
            _record_status_transition(
                db,
                shipment,
                "PENDIENTE_RECOGIDA",
                UUID(user.id),
                operation="accept_route_bid",
            )
        if row.id in trip_amounts:
            shipment.precio_aceptado = trip_amounts[row.id]
            shipment.moneda = bid.currency
        elif row.id in delivery_package_amounts:
            shipment.precio_aceptado = delivery_package_amounts[row.id]
            shipment.moneda = bid.currency
        shipment.transportador_id = bid.carrier_id
        shipment.transportador_preferente_id = None
        shipment.transportador_preferente_expira_at = None
        shipment.updated_at = now

    db.commit()
    db.refresh(bid)

    names = {
        stop.id: stop.name
        for stop in db.scalars(
            select(ShippingRouteRecipient).where(ShippingRouteRecipient.route_id == route.id)
        )
    }
    carrier = db.get(AppUser, bid.carrier_id)
    return _serialize_bid(db, bid, names, carrier.name if carrier is not None else "Transportador")


ROUTE_PACKAGE_ACTION_STATUS = {
    "RECOGER": "PENDIENTE_RECOGIDA",
    "ENTREGAR": "EN_TRANSITO",
    "INCIDENTE": "EN_TRANSITO",
}


@router.post("/{route_id}/packages/action", response_model=ShippingRouteOut)
def apply_shipping_route_package_action(
    route_id: UUID,
    command: RoutePackageActionCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    route = db.get(ShippingRoute, route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="La ruta no existe")

    user_id = UUID(user.id)
    is_sender = route.sender_id == user_id
    is_carrier = route.carrier_id == user_id
    if command.action == "RECOGER" and not (user.is_admin or is_carrier):
        raise HTTPException(
            status_code=403,
            detail="Solo el transportador asignado puede confirmar la recogida de la ruta",
        )
    if command.action == "ENTREGAR" and not (user.is_admin or is_carrier):
        raise HTTPException(
            status_code=403,
            detail="Solo el transportador asignado puede confirmar la entrega de la ruta",
        )
    if command.action == "INCIDENTE" and not (user.is_admin or is_carrier or is_sender):
        raise HTTPException(
            status_code=403,
            detail="Solo el remitente o el transportador asignado pueden reportar un incidente",
        )

    package_ids = list(dict.fromkeys(command.package_ids))
    package_rows = list(
        db.scalars(
            select(ShippingRoutePackage).where(
                ShippingRoutePackage.route_id == route.id,
                ShippingRoutePackage.id.in_(package_ids),
            )
        )
    )
    if len(package_rows) != len(package_ids):
        raise HTTPException(
            status_code=404,
            detail="Uno o más paquetes no pertenecen a la ruta seleccionada",
        )

    shipment_ids = [row.shipment_id for row in package_rows]
    shipments = {
        shipment.id: shipment
        for shipment in db.scalars(
            select(ShipmentRecord).where(ShipmentRecord.id.in_(shipment_ids))
        )
    }
    expected_status = ROUTE_PACKAGE_ACTION_STATUS[command.action]
    invalid: list[str] = []
    for row in package_rows:
        shipment = shipments.get(row.shipment_id)
        if shipment is None:
            invalid.append("Paquete sin envío asociado")
            continue
        if (shipment.estado or "").upper() != expected_status:
            code = str(shipment.id).split("-", 1)[0].upper()
            invalid.append(f"{code} ({shipment.estado})")
    if invalid:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Para {command.action} los paquetes deben estar en estado {expected_status}. "
                f"Revisa: {', '.join(invalid)}"
            ),
        )

    now = datetime.now(timezone.utc)
    transitioned: list[tuple[ShipmentRecord, str, str]] = []
    for row in package_rows:
        shipment = shipments[row.shipment_id]
        previous_status = (shipment.estado or "").strip().upper()
        if command.action == "RECOGER":
            _record_status_transition(
                db,
                shipment,
                "EN_TRANSITO",
                user_id,
                now,
                operation="route_pickup",
            )
            shipment.hora_recogida_real = now
            settle_shipment_commissions(db, shipment, "pickup", now)
        elif command.action == "ENTREGAR":
            _record_status_transition(
                db,
                shipment,
                "ENTREGADO",
                user_id,
                now,
                operation="route_delivery",
            )
            shipment.hora_entrega_real = now
            record_carrier_delivery_delay(db, shipment, now)
            settle_shipment_commissions(db, shipment, "delivery", now)
            transitioned.append((shipment, previous_status, "ENTREGADO"))
        else:
            _record_status_transition(
                db,
                shipment,
                "INCIDENTE",
                user_id,
                now,
                observation="Incidente reportado desde la gestión de la ruta",
                operation="route_incident",
            )
            transitioned.append((shipment, previous_status, "INCIDENTE"))
        shipment.updated_at = now

    _refresh_route_status(db, route, now)
    db.commit()
    db.refresh(route)
    for shipment, previous_status, new_status in transitioned:
        notify_shipment_transition(db, shipment, previous_status, new_status)
    return _serialize_route(db, route)
