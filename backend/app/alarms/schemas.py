from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class SystemAlarmOut(BaseModel):
    id: str
    priority: str
    alarm_type: str
    title: str
    description: str
    shipment_id: str | None = None
    shipment_code: str | None = None
    details: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class GeofenceDiagnosticLocationOut(BaseModel):
    latitude: float
    longitude: float
    accuracy_m: float | None = None
    address: str | None = None


class GeofenceDiagnosticFenceOut(BaseModel):
    center_latitude: float | None = None
    center_longitude: float | None = None
    radius_m: float
    reference_address: str | None = None
    distance_km: float | None = None
    distance_m: float | None = None
    inside: bool | None = None


class AlarmGeofenceDiagnosticOut(BaseModel):
    alarm_id: str
    alarm_type: str
    alarm_created_at: datetime
    shipment_id: str
    shipment_code: str
    shipment_status: str
    actor_name: str | None = None
    delivery_address: str
    reported_address: str | None = None
    captured_location: GeofenceDiagnosticLocationOut | None = None
    geofence: GeofenceDiagnosticFenceOut
    conclusion: str
