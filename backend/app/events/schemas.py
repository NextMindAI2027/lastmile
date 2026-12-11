from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class EventCommand(BaseModel):
    aggregate_type: str = Field(min_length=1, max_length=80)
    aggregate_id: str = Field(min_length=1, max_length=120)
    event_type: str = Field(min_length=1, max_length=100)
    actor_id: str | None = Field(default=None, max_length=120)
    payload: dict[str, Any] = Field(default_factory=dict)
    metadata: dict[str, Any] = Field(default_factory=dict)
    expected_version: int | None = Field(default=None, ge=0)
    idempotency_key: str | None = Field(default=None, max_length=180)


class EventRead(BaseModel):
    id: str
    aggregate_type: str
    aggregate_id: str
    event_type: str
    version: int
    actor_id: str
    occurred_at: datetime
    payload: dict[str, Any]
    metadata: dict[str, Any] = Field(validation_alias="metadata_json", serialization_alias="metadata")

    model_config = ConfigDict(from_attributes=True)


class ShipmentRead(BaseModel):
    shipment_id: str
    status: str
    sender_id: str
    carrier_id: str | None
    recipient_id: str | None
    state: dict[str, Any]
    version: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
