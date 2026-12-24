from datetime import datetime

from pydantic import BaseModel, Field


class NotificationItem(BaseModel):
    id: str
    type: str
    notification_code: str = "shipment_status_other"
    title: str
    description: str
    created_at: datetime
    read: bool = False
    shipment_id: str | None = None
    shipment_code: str | None = None
    action: str = "timeline"


class NotificationFeed(BaseModel):
    items: list[NotificationItem]
    unread_count: int
    total_count: int


class NotificationReadResult(BaseModel):
    marked: int


class NotificationPreferenceItem(BaseModel):
    code: str
    name: str
    description: str
    category: str
    in_app_enabled: bool = True
    email_enabled: bool = True
    enabled: bool = True
    updated_at: datetime | None = None


class NotificationPreferencesOut(BaseModel):
    items: list[NotificationPreferenceItem]
    enabled_count: int
    total_count: int


class NotificationPreferenceUpdateCommand(BaseModel):
    enabled: bool


class NotificationPreferenceBulkItem(BaseModel):
    code: str = Field(min_length=1, max_length=64)
    enabled: bool


class NotificationPreferencesUpdateCommand(BaseModel):
    items: list[NotificationPreferenceBulkItem] = Field(min_length=1, max_length=100)
