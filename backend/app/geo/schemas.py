from __future__ import annotations

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field, model_validator


class GeoConfigOut(BaseModel):
    validate_delivery_location: bool
    radius_m: float


class GeoGeocodeCommand(BaseModel):
    address: str = Field(min_length=3, max_length=500)


class GeoGeocodeOut(BaseModel):
    address: str
    display_name: str
    latitude: float
    longitude: float


class GeoGeofenceCommand(BaseModel):
    address: str | None = Field(default=None, min_length=3, max_length=500)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    radius_m: float | None = Field(default=None, gt=0, le=50_000)

    @model_validator(mode="after")
    def validate_source(self) -> GeoGeofenceCommand:
        has_address = bool((self.address or "").strip())
        has_latitude = self.latitude is not None
        has_longitude = self.longitude is not None
        if has_latitude != has_longitude:
            raise ValueError("La latitud y la longitud deben enviarse juntas")
        if not has_address and not (has_latitude and has_longitude):
            raise ValueError("Envía una dirección o las coordenadas latitude y longitude")
        return self


class GeoGeofenceStoreCommand(BaseModel):
    address: str | None = Field(default=None, min_length=3, max_length=500)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    radius_m: float | None = Field(default=None, gt=0, le=50_000)

    @model_validator(mode="after")
    def validate_coordinates(self) -> GeoGeofenceStoreCommand:
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("La latitud y la longitud deben enviarse juntas")
        return self


class GeoGeofenceOut(BaseModel):
    latitude: float
    longitude: float
    radius_m: float
    address: str | None = None
    display_name: str | None = None
    polygon: dict[str, Any]


class GeoValidateCommand(BaseModel):
    shipment_id: UUID | None = None
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class GeoValidateOut(BaseModel):
    shipment_id: str | None = None
    latitude: float
    longitude: float
    has_geofence: bool
    inside: bool
    matching_shipments: list[str] = Field(default_factory=list)


class ShipmentGeofenceOut(BaseModel):
    shipment_id: str
    code: str
    has_geofence: bool
    polygon: dict[str, Any] | None = None


class GeoZoneValidationCommand(BaseModel):
    address: str = Field(min_length=3, max_length=500)
    department: str = Field(min_length=2, max_length=100)
    city: str = Field(min_length=2, max_length=120)


class GeoZoneValidationOut(BaseModel):
    inside: bool
    zone_names: list[str] = Field(default_factory=list)


class GeolocationZoneUserOut(BaseModel):
    id: str
    name: str
    email: str
    role: str
    latitude: float | None = None
    longitude: float | None = None


class GeolocationZoneOut(BaseModel):
    id: str
    name: str
    filename: str
    department: str = ""
    city: str = ""
    geometry_type: str
    geojson: dict[str, Any]
    created_by_id: str | None = None
    created_at: datetime
    assigned_count: int = 0
    assigned_users: list[GeolocationZoneUserOut] = Field(default_factory=list)
