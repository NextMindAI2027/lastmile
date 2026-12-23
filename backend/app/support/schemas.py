from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

TicketScope = Literal["process", "outside"]
TicketStatus = Literal["abierto", "en_proceso", "resuelto", "cerrado"]
TicketPriority = Literal["baja", "media", "alta", "critica"]


class SupportModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class InvolvedPerson(SupportModel):
    name: str = Field(min_length=2, max_length=160)
    email: str | None = Field(default=None, max_length=254)
    role: str | None = Field(default=None, max_length=80)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("El nombre de la persona involucrada es obligatorio")
        return cleaned

    @field_validator("email", "role")
    @classmethod
    def clean_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str | None) -> str | None:
        if value is None:
            return None
        if value.count("@") != 1 or not value.split("@", 1)[1].strip():
            raise ValueError("El correo de la persona involucrada no es válido")
        return value.lower()


class SupportTicketCreate(SupportModel):
    scope: TicketScope = "process"
    process_node: str | None = Field(default=None, max_length=64)
    description: str = Field(min_length=10, max_length=4000)
    incident_date: date
    involved_people: list[InvolvedPerson] = Field(min_length=1, max_length=20)

    @field_validator("description")
    @classmethod
    def clean_description(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 10:
            raise ValueError("La descripción debe tener al menos 10 caracteres")
        return cleaned

    @field_validator("process_node")
    @classmethod
    def clean_process_node(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class SupportTicketCommentCreate(SupportModel):
    body: str = Field(min_length=2, max_length=4000)
    is_internal: bool = False

    @field_validator("body")
    @classmethod
    def clean_body(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("El comentario debe tener al menos 2 caracteres")
        return cleaned


class SupportTicketUpdate(SupportModel):
    status: TicketStatus | None = None
    priority: TicketPriority | None = None
    assigned_to_id: str | None = Field(default=None, max_length=64)


class SupportSettingsRead(BaseModel):
    support_email: str
    updated_at: datetime | None = None
    updated_by: str | None = None


class SupportSettingsUpdate(SupportModel):
    support_email: str = Field(min_length=5, max_length=254)

    @field_validator("support_email")
    @classmethod
    def validate_support_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if cleaned.count("@") != 1:
            raise ValueError("Ingresa un correo de soporte válido")
        local, domain = cleaned.split("@", 1)
        if not local or "." not in domain or domain.startswith(".") or domain.endswith("."):
            raise ValueError("Ingresa un correo de soporte válido")
        return cleaned


class SupportTicketSolutionCreate(SupportModel):
    solution: str = Field(min_length=10, max_length=4000)
    close_ticket: bool = False

    @field_validator("solution")
    @classmethod
    def clean_solution(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 10:
            raise ValueError("La solución debe tener al menos 10 caracteres")
        return cleaned


class SupportUserOut(BaseModel):
    id: str
    name: str
    email: str
    role: str


class SupportPersonOut(BaseModel):
    name: str
    email: str | None = None
    role: str | None = None


class SupportCommentOut(BaseModel):
    id: str
    author_name: str
    author_role: str
    body: str
    is_internal: bool
    created_at: datetime


class SupportHistoryOut(BaseModel):
    id: str
    event_type: str
    actor_name: str
    from_value: str
    to_value: str
    detail: str
    created_at: datetime


class SupportTicketSummaryOut(BaseModel):
    id: str
    code: str
    scope: TicketScope
    process_node: str | None = None
    process_node_label: str = ""
    description: str
    incident_date: date
    status: TicketStatus
    priority: TicketPriority
    requester: SupportUserOut
    assigned_to: SupportUserOut | None = None
    involved_people_count: int
    comment_count: int
    email_status: str
    email_error: str = ""
    requester_notified_at: datetime | None = None
    admin_notified_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    resolved_at: datetime | None = None
    closed_at: datetime | None = None


class SupportTicketDetailOut(SupportTicketSummaryOut):
    involved_people: list[SupportPersonOut] = Field(default_factory=list)
    comments: list[SupportCommentOut] = Field(default_factory=list)
    history: list[SupportHistoryOut] = Field(default_factory=list)


class SupportTicketSolutionOut(BaseModel):
    ticket: SupportTicketDetailOut
    email_sent: bool = False
    email_error: str = ""
