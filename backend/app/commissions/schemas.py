from datetime import datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


AccountStatus = Literal["active", "suspended", "closed"]


class CommissionSettlementItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    tariff_id: str
    tariff_name: str
    tariff_type: str
    tariff_value: Decimal
    applied_amount: Decimal
    currency: str


class CommissionSettlementOut(BaseModel):
    id: str
    user_id: str
    user_name: str
    user_role: str
    charge_kind: str = "freight"
    vas_service: str | None = None
    payment_timing: str
    event: str
    freight_amount: Decimal
    freight_currency: str
    total_amount: Decimal
    currency: str
    status: str
    account_status: str
    settled_at: datetime
    items: list[CommissionSettlementItemOut] = Field(default_factory=list)


class CommissionAccountOut(BaseModel):
    id: str
    user_id: str
    currency: str
    balance: Decimal
    status: AccountStatus
    created_at: datetime
    updated_at: datetime
    settlements: list[CommissionSettlementOut] = Field(default_factory=list)


class CommissionAccountStatusCommand(BaseModel):
    status: AccountStatus


class TrackingQueryOut(BaseModel):
    shipment_id: str
    query_number: int
    free_limit: int
    billable: bool
    charged: bool
    settlement_id: str | None = None
    tariff_name: str | None = None
    total_amount: Decimal | None = None
    currency: str | None = None


class AdminCommissionSettlementOut(CommissionSettlementOut):
    user_email: str | None = None


class AdminChargeShipmentSummaryOut(BaseModel):
    shipment_id: str
    code: str
    status: str
    origin: str
    destination: str
    description: str
    freight_amount: Decimal | None = None
    freight_currency: str
    sender_name: str
    sender_email: str | None = None
    recipient_name: str | None = None
    recipient_email: str | None = None
    carrier_name: str | None = None
    carrier_email: str | None = None
    settlement_count: int
    total_charged: Decimal
    currency: str
    last_settled_at: datetime
    created_at: datetime


class AdminChargeShipmentDetailOut(AdminChargeShipmentSummaryOut):
    accepted_value: Decimal | None = None
    payment_timing: str | None = None
    payment_method: str | None = None
    payment_provider: str | None = None
    pickup_at: datetime | None = None
    delivered_at: datetime | None = None
    suggested_delivery_at: datetime | None = None
    settlements: list[AdminCommissionSettlementOut] = Field(default_factory=list)


class AccountStatementSendOut(BaseModel):
    sent: bool
    settlement_id: str
    shipment_id: str
    shipment_code: str
    recipient: str
    actor_name: str
    statement_number: str
    amount: Decimal
    currency: str
    sent_at: datetime
    message_id: str | None = None
