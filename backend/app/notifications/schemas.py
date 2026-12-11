from datetime import datetime

from pydantic import BaseModel


class NotificationItem(BaseModel):
    id: str
    type: str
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
