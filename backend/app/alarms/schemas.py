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
