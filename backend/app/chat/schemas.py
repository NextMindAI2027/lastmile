from datetime import datetime

from pydantic import BaseModel, Field


class ChatAttachmentMeta(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    mime_type: str = Field(default="", max_length=120)
    size_bytes: int = Field(default=0, ge=0)
    kind: str = Field(default="other", max_length=20)


class ChatMessageCreate(BaseModel):
    body: str = Field(default="", max_length=4000)
    attachments: list[ChatAttachmentMeta] = Field(default_factory=list, max_length=10)


class ChatMessageRead(BaseModel):
    id: str
    shipment_id: str
    author_id: str
    author_name: str
    author_role: str
    body: str
    attachments: list[ChatAttachmentMeta]
    kind: str = "text"
    audio_mime_type: str | None = None
    audio_size_bytes: int | None = None
    audio_duration_ms: int | None = None
    created_at: datetime


class ConversationRead(BaseModel):
    shipment_id: str
    code: str
    origin: str
    destination: str
    status: str
    last_message: str
    last_message_at: datetime | None = None
    unread_count: int
