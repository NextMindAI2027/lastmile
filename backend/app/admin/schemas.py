from datetime import datetime
from typing import Any

from pydantic import BaseModel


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


class AdminUserRead(BaseModel):
    id: str
    name: str
    email: str
    role: str
    company: str
    phone: str
    city: str
    country: str
    usage_type: str
    account_type: str
    rating_avg: float
    rating_count: int
    is_active: bool
    created_at: datetime


class AdminNodeRead(BaseModel):
    id: str
    name: str
    email: str
    role: str
    bc_node_id: str
    is_active: bool
    created_at: datetime
