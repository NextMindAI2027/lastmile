from datetime import datetime

from pydantic import BaseModel, Field


class IncidentSupportCandidate(BaseModel):
    incident_id: str
    incident_code: str
    shipment_id: str
    shipment_code: str
    severity: str
    severity_label: str
    description: str
    occurred_at: datetime
    incident_location: str | None
    incident_latitude: float | None
    incident_longitude: float | None
    destination_address: str
    recipient_name: str
    recipient_phone: str
    support_plan_status: str | None = None


class IncidentSupportPlanCreate(BaseModel):
    package_intact: bool
    notes: str = Field(default="", max_length=2000)


class IncidentSupportPlanRead(BaseModel):
    id: str
    incident_id: str
    shipment_id: str
    status: str
    severity: str
    package_intact: bool
    pickup_address: str
    pickup_latitude: float | None
    pickup_longitude: float | None
    destination_address: str
    recipient_name: str
    recipient_phone: str
    notes: str
    notified_drivers: int
    created_at: datetime


class DriverIncidentNotificationRead(BaseModel):
    id: str
    support_plan_id: str
    shipment_id: str
    title: str
    message: str
    read: bool
    created_at: datetime
