from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.geo import service
from app.geo.schemas import (
    GeoConfigOut,
    GeoGeocodeCommand,
    GeoGeocodeOut,
    GeoGeofenceCommand,
    GeoGeofenceOut,
    GeoGeofenceStoreCommand,
    GeoValidateCommand,
    GeoValidateOut,
    ShipmentGeofenceOut,
)
from app.shipments.models import ShipmentRecord

router = APIRouter(prefix="/geo", tags=["geoEasy"])


def _user_uuid(user: AuthenticatedUser) -> UUID:
    try:
        return UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc


def _shipment_for_user(
    db: Session,
    shipment_id: UUID,
    user: AuthenticatedUser,
) -> ShipmentRecord:
    shipment = db.get(ShipmentRecord, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="La solicitud de entrega no existe")
    if user.is_admin:
        return shipment
    user_id = _user_uuid(user)
    if user_id not in {shipment.remitente_id, shipment.destinatario_id, shipment.transportador_id}:
        raise HTTPException(status_code=403, detail="No tienes acceso a este envío")
    return shipment


def _resolve_geofence_center(
    command: GeoGeofenceCommand,
) -> tuple[float, float, float, str | None, str | None]:
    radius_m = float(command.radius_m or service.DEFAULT_GEOFENCE_RADIUS_METERS)
    if command.latitude is not None and command.longitude is not None:
        return float(command.latitude), float(command.longitude), radius_m, None, None
    result = service.geocode_address(command.address or "")
    return result.latitude, result.longitude, radius_m, result.address, result.display_name


@router.get("/config", response_model=GeoConfigOut)
def get_geo_config(
    _user: AuthenticatedUser = Depends(get_current_user),
) -> GeoConfigOut:
    return GeoConfigOut(
        validate_delivery_location=bool(settings.validate_delivery_location),
        radius_m=float(service.DEFAULT_GEOFENCE_RADIUS_METERS),
    )


@router.post("/geocode", response_model=GeoGeocodeOut)
def geocode_address_endpoint(
    command: GeoGeocodeCommand,
    _user: AuthenticatedUser = Depends(get_current_user),
) -> GeoGeocodeOut:
    try:
        result = service.geocode_address(command.address)
    except service.GeoEasyError as exc:
        raise service.as_http_exception(exc) from exc
    return GeoGeocodeOut(
        address=result.address,
        display_name=result.display_name,
        latitude=result.latitude,
        longitude=result.longitude,
    )


@router.post("/geofence", response_model=GeoGeofenceOut)
def create_geofence_endpoint(
    command: GeoGeofenceCommand,
    db: Session = Depends(get_db),
    _user: AuthenticatedUser = Depends(get_current_user),
) -> GeoGeofenceOut:
    try:
        latitude, longitude, radius_m, address, display_name = _resolve_geofence_center(command)
        polygon = service.create_circular_polygon(db, latitude, longitude, radius_m)
    except service.GeoEasyError as exc:
        raise service.as_http_exception(exc) from exc
    return GeoGeofenceOut(
        latitude=latitude,
        longitude=longitude,
        radius_m=radius_m,
        address=address,
        display_name=display_name,
        polygon=polygon,
    )


@router.get("/shipments/{shipment_id}/geofence", response_model=ShipmentGeofenceOut)
def get_shipment_geofence_endpoint(
    shipment_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
) -> ShipmentGeofenceOut:
    shipment = _shipment_for_user(db, shipment_id, user)
    try:
        polygon = service.get_shipment_geofence(db, shipment.id)
    except service.GeoEasyError as exc:
        raise service.as_http_exception(exc) from exc
    return ShipmentGeofenceOut(
        shipment_id=str(shipment.id),
        code=str(shipment.id).split("-", 1)[0].upper(),
        has_geofence=polygon is not None,
        polygon=polygon,
    )


@router.post("/shipments/{shipment_id}/geofence", response_model=GeoGeofenceOut)
def create_shipment_geofence_endpoint(
    shipment_id: UUID,
    command: GeoGeofenceStoreCommand | None = None,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
) -> GeoGeofenceOut:
    shipment = _shipment_for_user(db, shipment_id, user)
    if not user.is_admin and shipment.remitente_id != _user_uuid(user):
        raise HTTPException(
            status_code=403,
            detail="Solo el remitente o un administrador pueden modificar la geocerca",
        )
    has_coordinates = command is not None and command.latitude is not None and command.longitude is not None
    address = (command.address if command is not None else None) or ""
    if not has_coordinates and not address.strip():
        address = shipment.dir_entrega
    resolved_command = GeoGeofenceCommand(
        address=address if address.strip() else None,
        latitude=command.latitude if has_coordinates and command is not None else None,
        longitude=command.longitude if has_coordinates and command is not None else None,
        radius_m=command.radius_m if command is not None else None,
    )
    try:
        latitude, longitude, radius_m, geocoded_address, display_name = _resolve_geofence_center(
            resolved_command
        )
        if not geocoded_address and address.strip():
            geocoded_address = address.strip()
        polygon = service.store_shipment_geofence(
            db,
            shipment.id,
            latitude,
            longitude,
            radius_m,
        )
        db.commit()
    except service.GeoEasyError as exc:
        db.rollback()
        raise service.as_http_exception(exc) from exc
    return GeoGeofenceOut(
        latitude=latitude,
        longitude=longitude,
        radius_m=radius_m,
        address=geocoded_address,
        display_name=display_name,
        polygon=polygon,
    )


@router.post("/validate", response_model=GeoValidateOut)
def validate_location_endpoint(
    command: GeoValidateCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
) -> GeoValidateOut:
    if command.shipment_id is not None:
        shipment = _shipment_for_user(db, command.shipment_id, user)
        try:
            inside = service.point_in_shipment_geofence(
                db,
                shipment.id,
                command.latitude,
                command.longitude,
            )
        except service.GeoEasyError as exc:
            raise service.as_http_exception(exc) from exc
        return GeoValidateOut(
            shipment_id=str(shipment.id),
            latitude=command.latitude,
            longitude=command.longitude,
            has_geofence=inside is not None,
            inside=bool(inside),
        )
    if not user.is_admin:
        raise HTTPException(
            status_code=403,
            detail="Indica shipment_id o usa una cuenta administrador para consultar todas las geocercas",
        )
    try:
        matches = service.find_shipments_containing_point(
            db,
            command.latitude,
            command.longitude,
        )
    except service.GeoEasyError as exc:
        raise service.as_http_exception(exc) from exc
    return GeoValidateOut(
        latitude=command.latitude,
        longitude=command.longitude,
        has_geofence=True,
        inside=bool(matches),
        matching_shipments=[str(item) for item in matches],
    )
