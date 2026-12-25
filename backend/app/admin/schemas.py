import re
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.core.address_validation import validate_address_with_location


class AdminTotals(BaseModel):
    packages: int
    routes: int
    incidents: int
    users: int
    nodes: int
    active_nodes: int
    transactions: int
    transactions_period: int
    events_today: int
    delivered: int
    in_transit: int
    pending: int
    cancelled: int


class AdminStatusCount(BaseModel):
    status: str
    count: int


class AdminSeriesPoint(BaseModel):
    date: str
    packages: int
    transactions: int
    deliveries: int


class AdminEventRead(BaseModel):
    id: str
    event_type: str
    aggregate_type: str
    aggregate_id: str
    actor_id: str
    actor_name: str | None = None
    actor_role: str | None = None
    version: int
    occurred_at: datetime
    payload: dict[str, Any]


class AdminVersionHistoryRead(BaseModel):
    id: int
    version: str
    semantic_version: str
    build_date: str
    change_type: Literal["MAJOR", "MINOR", "PATCH"]
    title: str
    changes: list[str]
    created_at: datetime


class AdminSummaryRead(BaseModel):
    days: int
    totals: AdminTotals
    series: list[AdminSeriesPoint]
    statuses: list[AdminStatusCount]
    recent_events: list[AdminEventRead]


class MetricsPeriod(BaseModel):
    start: str
    end: str
    granularity: str


class MetricsTotals(BaseModel):
    shipments_created: int
    deliveries: int
    transitions: int
    bids: int
    incidents: int
    registered_recipient_deliveries: int
    unregistered_recipient_deliveries: int
    average_delivery_hours: float | None
    average_transition_hours: float | None
    average_time_to_pickup_hours: float | None
    average_time_in_transit_hours: float | None
    on_time_delivery_rate: float | None


class MetricsSeriesPoint(BaseModel):
    bucket: str
    shipments: int
    deliveries: int
    transitions: int


class TransitionMetric(BaseModel):
    from_status: str | None
    to_status: str
    count: int
    average_hours: float | None
    minimum_hours: float | None
    maximum_hours: float | None


class RatingMetric(BaseModel):
    actor_role: str
    ratings_count: int
    average: float | None
    punctuality: float | None
    package_condition: float | None
    communication: float | None


class StatusMetric(BaseModel):
    status: str
    count: int


class AdminMetricsRead(BaseModel):
    period: MetricsPeriod
    totals: MetricsTotals
    series: list[MetricsSeriesPoint]
    transition_intervals: list[TransitionMetric]
    ratings_by_actor: list[RatingMetric]
    status_distribution: list[StatusMetric]


class StandardMetricRead(BaseModel):
    key: str
    label: str
    value: float | None
    unit: str
    formula: str
    note: str = ""


class AdminStandardMetricsRead(BaseModel):
    period: dict[str, str | int]
    metrics: list[StandardMetricRead]


AdminUserRole = Literal["remitente", "transportista", "receptor", "administrador"]
EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


class AdminUserCreateCommand(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=8, max_length=1024)
    role: AdminUserRole
    company: str = Field(default="", max_length=160)
    phone: str = Field(default="", max_length=32)
    address: str = Field(default="", max_length=250)
    city_id: str = Field(default="BOG", min_length=2, max_length=8)
    usage_type: Literal["personal", "empresarial"] = "personal"
    account_type: Literal["freemium", "premium"] = "freemium"
    is_active: bool = True

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("El nombre debe contener al menos dos caracteres")
        return cleaned

    @field_validator("company", "phone")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        email = value.strip().lower()
        if not EMAIL_PATTERN.fullmatch(email):
            raise ValueError("Ingresa un correo electrónico válido")
        return email

    @field_validator("address")
    @classmethod
    def validate_address(cls, value: str) -> str:
        address = value.strip()
        if not address:
            return ""
        if len(address) < 5:
            raise ValueError("La dirección debe tener al menos 5 caracteres")
        return validate_address_with_location(address)

    @model_validator(mode="after")
    def validate_usage_fields(self) -> "AdminUserCreateCommand":
        if self.usage_type == "empresarial":
            if not self.company.strip():
                raise ValueError("La empresa es obligatoria para el uso empresarial")
            if not self.phone.strip():
                raise ValueError("El teléfono es obligatorio para el uso empresarial")
        return self


class AdminUserUpdateCommand(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    email: str | None = Field(default=None, min_length=3, max_length=254)
    role: AdminUserRole | None = None
    company: str | None = Field(default=None, max_length=160)
    phone: str | None = Field(default=None, max_length=32)
    address: str | None = Field(default=None, max_length=250)
    city_id: str | None = Field(default=None, min_length=2, max_length=8)
    usage_type: Literal["personal", "empresarial"] | None = None
    account_type: Literal["freemium", "premium"] | None = None
    is_active: bool | None = None
    bids_blocked: bool | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("El nombre debe contener al menos dos caracteres")
        return cleaned

    @field_validator("company", "phone")
    @classmethod
    def strip_text(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str | None) -> str | None:
        if value is None:
            return None
        email = value.strip().lower()
        if not EMAIL_PATTERN.fullmatch(email):
            raise ValueError("Ingresa un correo electrónico válido")
        return email

    @field_validator("address")
    @classmethod
    def validate_address(cls, value: str | None) -> str | None:
        if value is None:
            return None
        address = value.strip()
        if not address:
            return ""
        if len(address) < 5:
            raise ValueError("La dirección debe tener al menos 5 caracteres")
        return validate_address_with_location(address)

    @model_validator(mode="after")
    def require_some_field(self) -> "AdminUserUpdateCommand":
        if not self.model_fields_set:
            raise ValueError("Debes indicar al menos un campo a actualizar")
        return self


class AdminUserRead(BaseModel):
    id: str
    name: str
    email: str
    role: str
    company: str
    phone: str
    address: str
    city: str
    country: str
    city_id: str
    usage_type: str
    islocal: bool = False
    account_type: str
    account_type_id: int
    rating_avg: float
    rating_count: int
    is_active: bool
    bids_blocked: bool = False
    bids_blocked_at: datetime | None = None
    bids_blocked_reason: str | None = None
    created_at: datetime
    updated_at: datetime
    last_login: datetime | None = None


class AdminNodeRead(BaseModel):
    id: str
    name: str
    email: str
    role: str
    bc_node_id: str
    is_active: bool
    created_at: datetime
