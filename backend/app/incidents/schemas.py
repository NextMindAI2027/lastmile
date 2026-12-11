from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator


IncidentSeverity = Literal["critical", "high", "medium"]


class IncidentCreateCommand(BaseModel):
    types: list[str] = Field(min_length=1, max_length=12)
    categories: list[str] = Field(default_factory=list, max_length=12)
    severity: IncidentSeverity
    severity_label: str = Field(min_length=1, max_length=60)
    incident_code: str = Field(default="", max_length=16)
    description: str = Field(min_length=1, max_length=4000)
    actions: str = Field(default="", max_length=2000)
    occurred_at: datetime | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    accuracy_m: float | None = Field(default=None, ge=0, le=100000)
    location_address: str | None = Field(default=None, max_length=500)
    photo_data_url: str | None = Field(default=None, max_length=8_000_000)

    @model_validator(mode="after")
    def validate_location(self) -> "IncidentCreateCommand":
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("latitude y longitude deben enviarse juntas")
        cleaned_types = [value.strip() for value in self.types if value.strip()]
        if not cleaned_types:
            raise ValueError("Debes seleccionar al menos un tipo de incidente")
        object.__setattr__(self, "types", cleaned_types)
        object.__setattr__(self, "categories", [value.strip() for value in self.categories if value.strip()])
        object.__setattr__(self, "description", self.description.strip())
        object.__setattr__(self, "actions", self.actions.strip())
        object.__setattr__(self, "incident_code", self.incident_code.strip())
        if not self.description:
            raise ValueError("La descripción del incidente es obligatoria")
        return self


class IncidentUpdateCommand(BaseModel):
    description: str = Field(min_length=1, max_length=4000)
    actions: str = Field(default="", max_length=2000)

    @model_validator(mode="after")
    def validate_description(self) -> "IncidentUpdateCommand":
        object.__setattr__(self, "description", self.description.strip())
        object.__setattr__(self, "actions", self.actions.strip())
        if not self.description:
            raise ValueError("La descripción del incidente es obligatoria")
        return self


class IncidentContextOut(BaseModel):
    shipment_id: str
    code: str
    status: str
    origin: str
    destination: str
    sender_name: str
    sender_email: str
    recipient_name: str
    recipient_email: str | None = None
    recipient_phone: str = ""
    carrier_name: str = ""
    carrier_email: str = ""


class IncidentOut(BaseModel):
    id: str
    code: str
    shipment_id: str
    reporter_id: str
    reporter_name: str
    types: list[str]
    categories: list[str]
    severity: str
    severity_label: str
    incident_code: str
    description: str
    actions: str
    occurred_at: datetime
    latitude: float | None = None
    longitude: float | None = None
    accuracy_m: float | None = None
    location_address: str | None = None
    photo_attachment_id: str | None = None
    chat_message_id: str | None = None
    email_status: str
    email_recipients: list[str] = Field(default_factory=list)
    email_error: str | None = None
    created_at: datetime


class IncidentListOut(BaseModel):
    context: IncidentContextOut
    incidents: list[IncidentOut]
