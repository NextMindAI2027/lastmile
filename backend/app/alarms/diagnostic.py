"""Diagnóstico de alarmas de validación de geocerca de entrega."""
from __future__ import annotations

import logging
import math
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.alarms.models import SystemAlarm
from app.alarms.schemas import (
    AlarmGeofenceDiagnosticOut,
    GeofenceDiagnosticFenceOut,
    GeofenceDiagnosticLocationOut,
)
from app.alarms.service import ALARM_TYPE_DELIVERY_OUTSIDE_GEOFENCE
from app.geo import service as geo_service

logger = logging.getLogger(__name__)


class GeofenceDiagnosticError(Exception):
    def __init__(self, detail: str, status_code: int = 422) -> None:
        super().__init__(detail)
        self.detail = detail
        self.status_code = status_code


@dataclass(frozen=True, slots=True)
class ShipmentGeofenceSnapshot:
    shipment_status: str
    delivery_address: str
    center_latitude: float | None
    center_longitude: float | None
    inside: bool | None


def _coordinate(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def haversine_km(
    latitude_a: float,
    longitude_a: float,
    latitude_b: float,
    longitude_b: float,
) -> float:
    radius = 6371.0
    lat_a = math.radians(latitude_a)
    lat_b = math.radians(latitude_b)
    delta_lat = math.radians(latitude_b - latitude_a)
    delta_lon = math.radians(longitude_b - longitude_a)
    value = (
        math.sin(delta_lat / 2) ** 2
        + math.cos(lat_a) * math.cos(lat_b) * math.sin(delta_lon / 2) ** 2
    )
    return 2 * radius * math.atan2(math.sqrt(value), math.sqrt(max(0.0, 1 - value)))


def load_shipment_geofence_snapshot(
    db: Session,
    shipment_id: UUID,
    *,
    latitude: float | None,
    longitude: float | None,
) -> ShipmentGeofenceSnapshot | None:
    inside_expression = "NULL"
    params: dict[str, Any] = {"shipment_id": shipment_id}
    if latitude is not None and longitude is not None:
        params["latitude"] = latitude
        params["longitude"] = longitude
        inside_expression = (
            "ST_Contains("
            "delivery_geofence, "
            "ST_SetSRID(ST_MakePoint("
            "CAST(:longitude AS double precision), "
            "CAST(:latitude AS double precision)), 4326))"
        )
    row = db.execute(
        text(
            f"""
            SELECT
                estado,
                dir_entrega,
                CASE WHEN delivery_geofence IS NULL THEN NULL
                     ELSE ST_Y(ST_Centroid(delivery_geofence)) END AS center_latitude,
                CASE WHEN delivery_geofence IS NULL THEN NULL
                     ELSE ST_X(ST_Centroid(delivery_geofence)) END AS center_longitude,
                CASE WHEN delivery_geofence IS NULL THEN NULL
                     ELSE {inside_expression} END AS inside
            FROM shipments
            WHERE id = :shipment_id
            """
        ),
        params,
    ).first()
    if row is None:
        return None
    return ShipmentGeofenceSnapshot(
        shipment_status=str(row.estado or ""),
        delivery_address=str(row.dir_entrega or ""),
        center_latitude=_coordinate(row.center_latitude),
        center_longitude=_coordinate(row.center_longitude),
        inside=bool(row.inside) if row.inside is not None else None,
    )


def _reverse_address(
    latitude: float | None,
    longitude: float | None,
    reverse_geocoder: Callable[[float, float], geo_service.GeocodeResult],
) -> str | None:
    if latitude is None or longitude is None:
        return None
    try:
        result = reverse_geocoder(latitude, longitude)
    except geo_service.GeoEasyError as exc:
        logger.warning(
            "No fue posible obtener dirección de referencia para %s, %s: %s",
            latitude,
            longitude,
            exc.detail,
        )
        return None
    except Exception:
        logger.exception(
            "Error inesperado obteniendo dirección de referencia para %s, %s",
            latitude,
            longitude,
        )
        return None
    return result.display_name or None


def _diagnostic_conclusion(
    *,
    captured: GeofenceDiagnosticLocationOut | None,
    center_latitude: float | None,
    center_longitude: float | None,
    distance_km: float | None,
    inside: bool | None,
    delivery_address: str,
    radius_m: float,
) -> str:
    if captured is None:
        return (
            "No se recibió ubicación GPS en el intento de entrega; "
            "no es posible contrastarla con la geocerca."
        )
    if center_latitude is None or center_longitude is None:
        return "El envío no tiene una geocerca de entrega disponible para el diagnóstico."
    if inside is True:
        return (
            f"La ubicación GPS recibida está dentro de la geocerca de entrega "
            f"(radio {radius_m:.0f} m)."
        )
    position = captured.address or f"{captured.latitude:.6f}, {captured.longitude:.6f}"
    distance_text = (
        f", a {distance_km:.2f} km del centro de la geocerca"
        if distance_km is not None
        else ""
    )
    return (
        f"La ubicación GPS recibida está en {position}{distance_text} "
        f"(dirección de entrega: {delivery_address}), por lo que está fuera del "
        f"radio de {radius_m:.0f} m."
    )


def compute_alarm_geofence_diagnostic(
    alarm: SystemAlarm,
    snapshot: ShipmentGeofenceSnapshot,
    *,
    reverse_geocoder: Callable[[float, float], geo_service.GeocodeResult] | None = None,
) -> AlarmGeofenceDiagnosticOut:
    details = alarm.details if isinstance(alarm.details, dict) else {}
    latitude = _coordinate(details.get("latitude"))
    longitude = _coordinate(details.get("longitude"))
    accuracy = _coordinate(details.get("accuracy_m"))
    actor_name = str(details.get("actor_name") or "").strip() or None
    reported_address = str(details.get("address") or "").strip() or None
    geocoder = reverse_geocoder or geo_service.reverse_geocode

    captured: GeofenceDiagnosticLocationOut | None = None
    if latitude is not None and longitude is not None:
        captured = GeofenceDiagnosticLocationOut(
            latitude=latitude,
            longitude=longitude,
            accuracy_m=accuracy,
            address=_reverse_address(latitude, longitude, geocoder),
        )

    reference_address = _reverse_address(
        snapshot.center_latitude,
        snapshot.center_longitude,
        geocoder,
    )
    distance_km: float | None = None
    if (
        captured is not None
        and snapshot.center_latitude is not None
        and snapshot.center_longitude is not None
    ):
        distance_km = round(
            haversine_km(
                snapshot.center_latitude,
                snapshot.center_longitude,
                captured.latitude,
                captured.longitude,
            ),
            2,
        )
    distance_m = round(distance_km * 1000, 1) if distance_km is not None else None
    radius_m = geo_service.DEFAULT_GEOFENCE_RADIUS_METERS
    conclusion = _diagnostic_conclusion(
        captured=captured,
        center_latitude=snapshot.center_latitude,
        center_longitude=snapshot.center_longitude,
        distance_km=distance_km,
        inside=snapshot.inside,
        delivery_address=snapshot.delivery_address,
        radius_m=radius_m,
    )
    shipment_id = str(alarm.shipment_id)
    return AlarmGeofenceDiagnosticOut(
        alarm_id=str(alarm.id),
        alarm_type=alarm.alarm_type,
        alarm_created_at=alarm.created_at,
        shipment_id=shipment_id,
        shipment_code=shipment_id.split("-", 1)[0].upper(),
        shipment_status=snapshot.shipment_status,
        actor_name=actor_name,
        delivery_address=snapshot.delivery_address,
        reported_address=reported_address,
        captured_location=captured,
        geofence=GeofenceDiagnosticFenceOut(
            center_latitude=snapshot.center_latitude,
            center_longitude=snapshot.center_longitude,
            radius_m=radius_m,
            reference_address=reference_address,
            distance_km=distance_km,
            distance_m=distance_m,
            inside=snapshot.inside,
        ),
        conclusion=conclusion,
    )


def build_geofence_alarm_diagnostic(
    db: Session,
    alarm: SystemAlarm,
) -> AlarmGeofenceDiagnosticOut:
    if alarm.alarm_type != ALARM_TYPE_DELIVERY_OUTSIDE_GEOFENCE:
        raise GeofenceDiagnosticError(
            "El diagnóstico de geocerca solo está disponible para alarmas "
            "de validación de geocerca."
        )
    if alarm.shipment_id is None:
        raise GeofenceDiagnosticError("La alarma no tiene un envío asociado.", status_code=404)
    details = alarm.details if isinstance(alarm.details, dict) else {}
    latitude = _coordinate(details.get("latitude"))
    longitude = _coordinate(details.get("longitude"))
    snapshot = load_shipment_geofence_snapshot(
        db,
        alarm.shipment_id,
        latitude=latitude,
        longitude=longitude,
    )
    if snapshot is None:
        raise GeofenceDiagnosticError("El envío asociado a la alarma no existe.", status_code=404)
    return compute_alarm_geofence_diagnostic(alarm, snapshot)
