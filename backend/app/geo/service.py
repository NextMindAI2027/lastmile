from __future__ import annotations

import json
import logging
import threading
import time
from dataclasses import dataclass
from typing import Any
from uuid import UUID

from fastapi import HTTPException
from geopy.exc import (
    GeocoderAuthenticationFailure,
    GeocoderQuotaExceeded,
    GeocoderServiceError,
    GeocoderTimedOut,
    GeocoderUnavailable,
)
from geopy.geocoders import Nominatim
from sqlalchemy import text
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

DEFAULT_GEOFENCE_RADIUS_METERS = 200.0
NOMINATIM_USER_AGENT = "EnvioFacil-geoEasy/1.0 (https://enviofacil.tech)"
NOMINATIM_TIMEOUT_SECONDS = 10.0
_NOMINATIM_MIN_INTERVAL_SECONDS = 1.0
_geocoder_lock = threading.Lock()
_last_nominatim_call = 0.0


class GeoEasyError(Exception):
    status_code = 500

    def __init__(self, detail: str) -> None:
        super().__init__(detail)
        self.detail = detail


class GeoEasyAddressNotFoundError(GeoEasyError):
    status_code = 422


class GeoEasyServiceError(GeoEasyError):
    status_code = 502


class GeoEasyGeofenceError(GeoEasyError):
    status_code = 500


@dataclass(frozen=True, slots=True)
class GeocodeResult:
    address: str
    display_name: str
    latitude: float
    longitude: float


def as_http_exception(error: GeoEasyError) -> HTTPException:
    return HTTPException(status_code=error.status_code, detail=error.detail)


def _wait_for_nominatim_slot() -> None:
    global _last_nominatim_call
    with _geocoder_lock:
        elapsed = time.monotonic() - _last_nominatim_call
        remaining = _NOMINATIM_MIN_INTERVAL_SECONDS - elapsed
        if remaining > 0:
            time.sleep(remaining)
        _last_nominatim_call = time.monotonic()


def _nominatim_geocode(address: str):
    geocoder = Nominatim(
        user_agent=NOMINATIM_USER_AGENT,
        timeout=NOMINATIM_TIMEOUT_SECONDS,
    )
    return geocoder.geocode(
        address,
        exactly_one=True,
        addressdetails=True,
        language="es",
    )


def geocode_address(address: str) -> GeocodeResult:
    """Convierte una dirección legible en coordenadas usando Nominatim (geopy)."""
    cleaned = " ".join((address or "").split())
    if len(cleaned) < 3:
        raise GeoEasyAddressNotFoundError("Ingresa una dirección válida para geocodificar")
    _wait_for_nominatim_slot()
    try:
        location = _nominatim_geocode(cleaned)
    except (
        GeocoderTimedOut,
        GeocoderUnavailable,
        GeocoderServiceError,
        GeocoderQuotaExceeded,
        GeocoderAuthenticationFailure,
    ) as exc:
        logger.warning("Nominatim no respondió para %r: %s", cleaned, exc)
        raise GeoEasyServiceError(
            "No fue posible conectar con el servicio de geocodificación Nominatim"
        ) from exc
    except Exception as exc:
        logger.exception("Error inesperado consultando Nominatim para %r", cleaned)
        raise GeoEasyServiceError(
            "No fue posible conectar con el servicio de geocodificación Nominatim"
        ) from exc
    if location is None or location.latitude is None or location.longitude is None:
        raise GeoEasyAddressNotFoundError(
            f"No se encontró la dirección: {cleaned}"
        )
    return GeocodeResult(
        address=cleaned,
        display_name=str(location.address or cleaned),
        latitude=float(location.latitude),
        longitude=float(location.longitude),
    )


def create_circular_polygon(
    db: Session,
    latitude: float,
    longitude: float,
    radius_m: float = DEFAULT_GEOFENCE_RADIUS_METERS,
) -> dict[str, Any]:
    """Genera un polígono circular (EPSG:4326) usando PostGIS ST_Buffer."""
    try:
        raw = db.execute(
            text(
                """
                SELECT ST_AsGeoJSON(
                    ST_Buffer(
                        ST_SetSRID(
                            ST_MakePoint(
                                CAST(:longitude AS double precision),
                                CAST(:latitude AS double precision)
                            ),
                            4326
                        )::geography,
                        CAST(:radius_m AS double precision)
                    )::geometry
                ) AS polygon
                """
            ),
            {"longitude": longitude, "latitude": latitude, "radius_m": radius_m},
        ).scalar_one()
    except GeoEasyError:
        raise
    except Exception as exc:
        logger.exception("No fue posible crear la geocerca con PostGIS")
        raise GeoEasyGeofenceError(
            "No fue posible crear la geocerca en PostGIS"
        ) from exc
    if not raw:
        raise GeoEasyGeofenceError("PostGIS no devolvió el polígono de la geocerca")
    try:
        polygon = json.loads(raw)
    except (TypeError, ValueError) as exc:
        raise GeoEasyGeofenceError("El polígono de la geocerca no es válido") from exc
    if not isinstance(polygon, dict) or polygon.get("type") != "Polygon":
        raise GeoEasyGeofenceError("PostGIS no generó un polígono válido")
    return polygon


def store_shipment_geofence(
    db: Session,
    shipment_id: UUID,
    latitude: float,
    longitude: float,
    radius_m: float = DEFAULT_GEOFENCE_RADIUS_METERS,
) -> dict[str, Any]:
    """Calcula con ST_Buffer y almacena la geocerca en la columna del envío."""
    try:
        raw = db.execute(
            text(
                """
                UPDATE shipments
                SET delivery_geofence = ST_Buffer(
                    ST_SetSRID(
                        ST_MakePoint(
                            CAST(:longitude AS double precision),
                            CAST(:latitude AS double precision)
                        ),
                        4326
                    )::geography,
                    CAST(:radius_m AS double precision)
                )::geometry
                WHERE id = :shipment_id
                RETURNING ST_AsGeoJSON(delivery_geofence) AS polygon
                """
            ),
            {
                "shipment_id": shipment_id,
                "longitude": longitude,
                "latitude": latitude,
                "radius_m": radius_m,
            },
        ).first()
    except GeoEasyError:
        raise
    except Exception as exc:
        logger.exception("No fue posible almacenar la geocerca del envío %s", shipment_id)
        raise GeoEasyGeofenceError(
            "No fue posible almacenar la geocerca del envío"
        ) from exc
    if raw is None:
        raise GeoEasyGeofenceError("El envío no existe para asociar la geocerca")
    try:
        polygon = json.loads(raw[0])
    except (TypeError, ValueError) as exc:
        raise GeoEasyGeofenceError("El polígono almacenado no es válido") from exc
    return polygon


def get_shipment_geofence(db: Session, shipment_id: UUID) -> dict[str, Any] | None:
    try:
        raw = db.execute(
            text(
                """
                SELECT ST_AsGeoJSON(delivery_geofence)
                FROM shipments
                WHERE id = :shipment_id
                  AND delivery_geofence IS NOT NULL
                """
            ),
            {"shipment_id": shipment_id},
        ).scalar_one_or_none()
    except Exception as exc:
        logger.exception("No fue posible leer la geocerca del envío %s", shipment_id)
        raise GeoEasyGeofenceError("No fue posible consultar la geocerca del envío") from exc
    if not raw:
        return None
    try:
        return json.loads(raw)
    except (TypeError, ValueError) as exc:
        raise GeoEasyGeofenceError("La geocerca almacenada no es válida") from exc


def has_shipment_geofence(db: Session, shipment_id: UUID) -> bool:
    try:
        value = db.execute(
            text(
                """
                SELECT delivery_geofence IS NOT NULL
                FROM shipments
                WHERE id = :shipment_id
                """
            ),
            {"shipment_id": shipment_id},
        ).scalar_one_or_none()
    except Exception as exc:
        logger.exception("No fue posible verificar la geocerca del envío %s", shipment_id)
        raise GeoEasyGeofenceError("No fue posible consultar la geocerca del envío") from exc
    return bool(value)


def point_in_shipment_geofence(
    db: Session,
    shipment_id: UUID,
    latitude: float,
    longitude: float,
) -> bool | None:
    """Valida con ST_Contains directamente en SQL si el punto está dentro de la geocerca."""
    try:
        value = db.execute(
            text(
                """
                SELECT ST_Contains(
                    delivery_geofence,
                    ST_SetSRID(
                        ST_MakePoint(
                            CAST(:longitude AS double precision),
                            CAST(:latitude AS double precision)
                        ),
                        4326
                    )
                )
                FROM shipments
                WHERE id = :shipment_id
                  AND delivery_geofence IS NOT NULL
                """
            ),
            {
                "shipment_id": shipment_id,
                "latitude": latitude,
                "longitude": longitude,
            },
        ).scalar_one_or_none()
    except Exception as exc:
        logger.exception("No fue posible validar la geocerca del envío %s", shipment_id)
        raise GeoEasyGeofenceError("No fue posible validar la ubicación con PostGIS") from exc
    if value is None:
        return None
    return bool(value)


def find_shipments_containing_point(
    db: Session,
    latitude: float,
    longitude: float,
    *,
    limit: int = 50,
) -> list[UUID]:
    """Busca geocercas que contienen un punto usando ST_Contains (índice GIST)."""
    try:
        rows = db.execute(
            text(
                """
                SELECT id
                FROM shipments
                WHERE delivery_geofence IS NOT NULL
                  AND ST_Contains(
                      delivery_geofence,
                      ST_SetSRID(
                          ST_MakePoint(
                              CAST(:longitude AS double precision),
                              CAST(:latitude AS double precision)
                          ),
                          4326
                      )
                  )
                ORDER BY created_at DESC
                LIMIT :limit
                """
            ),
            {
                "longitude": longitude,
                "latitude": latitude,
                "limit": max(1, min(int(limit), 200)),
            },
        ).scalars().all()
    except Exception as exc:
        logger.exception("No fue posible consultar las geocercas con PostGIS")
        raise GeoEasyGeofenceError("No fue posible consultar las geocercas") from exc
    return list(rows)
