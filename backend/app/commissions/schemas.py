from datetime import datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


AccountStatus = Literal["active", "suspended", "closed"]
CollectionMethod = Literal["efectivo", "transferencia", "consignacion", "otro"]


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


class AdminVasUsageOut(BaseModel):
    id: str
    sequence: int
    reference_id: str | None = None
    free_limit: int
    billable: bool
    charged: bool
    tariff_name: str | None = None
    amount: Decimal
    currency: str
    occurred_at: datetime
    settlement_id: str | None = None
    is_current: bool = False


class AdminVasSettlementDetailOut(BaseModel):
    service: str
    service_label: str
    total_label: str
    additional_label: str
    total_usages: int
    additional_usages: int
    free_usages: int
    free_limit: int
    current_sequence: int | None = None
    tariff_name: str
    tariff_type: str
    tariff_value: Decimal
    applied_amount: Decimal
    currency: str
    usages: list[AdminVasUsageOut] = Field(default_factory=list)


class AdminCommissionSettlementOut(CommissionSettlementOut):
    user_email: str | None = None
    vas_detail: AdminVasSettlementDetailOut | None = None


class AdminChargeActorSummaryOut(BaseModel):
    user_id: str
    user_name: str
    user_role: str
    user_email: str | None = None
    settlement_count: int
    total_charged: Decimal
    currency: str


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
    charged_users: list[AdminChargeActorSummaryOut] = Field(default_factory=list)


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


class UserAccountStatementLineOut(BaseModel):
    settlement_id: str
    shipment_id: str
    shipment_code: str
    charge_kind: str = "freight"
    vas_service: str | None = None
    event: str
    payment_timing: str
    total_amount: Decimal
    currency: str
    settled_at: datetime
    items: list[CommissionSettlementItemOut] = Field(default_factory=list)


class UserAccountStatementSendOut(BaseModel):
    sent: bool
    user_id: str
    account_id: str
    recipient: str
    actor_name: str
    statement_number: str
    billed_total: Decimal
    collected_total: Decimal
    outstanding_total: Decimal
    currency: str
    settlement_count: int
    sent_at: datetime
    message_id: str | None = None


class CommissionCollectionCreate(BaseModel):
    amount: Decimal = Field(gt=0)
    method: CollectionMethod = "transferencia"
    reference: str | None = Field(default=None, max_length=120)
    note: str | None = Field(default=None, max_length=500)
    collected_at: datetime | None = None


class CommissionCollectionOut(BaseModel):
    id: str
    account_id: str
    user_id: str
    user_name: str
    user_role: str
    user_email: str | None = None
    amount: Decimal
    currency: str
    method: str
    reference: str | None = None
    note: str | None = None
    collected_at: datetime
    created_by: str | None = None
    created_at: datetime


class FinanceAgingBucketOut(BaseModel):
    key: str
    label: str
    amount: Decimal
    share: Decimal


class FinanceKindBreakdownOut(BaseModel):
    key: str
    label: str
    total: Decimal
    settlement_count: int
    share: Decimal


class FinanceTariffBreakdownOut(BaseModel):
    tariff_name: str
    tariff_type: str
    applied_total: Decimal
    item_count: int
    share: Decimal


class FinanceRoleBreakdownOut(BaseModel):
    role: str
    label: str
    billed_total: Decimal
    collected_total: Decimal
    outstanding_total: Decimal
    collection_rate: Decimal
    account_count: int


class FinanceAccountSummaryOut(BaseModel):
    account_id: str
    user_id: str
    user_name: str
    user_role: str
    user_email: str | None = None
    account_status: str
    currency: str
    billed_total: Decimal
    collected_total: Decimal
    outstanding_total: Decimal
    collection_rate: Decimal
    portfolio_level: Decimal
    settlement_count: int
    last_settlement_at: datetime | None = None
    last_collection_at: datetime | None = None


class FinanceMonthlyPointOut(BaseModel):
    month: str
    billed_total: Decimal
    collected_total: Decimal


class AdminFinanceDashboardOut(BaseModel):
    generated_at: datetime
    currency: str
    billed_total: Decimal
    collected_total: Decimal
    outstanding_total: Decimal
    collection_rate: Decimal
    portfolio_level: Decimal
    overdue_total: Decimal
    freight_total: Decimal
    vas_total: Decimal
    freight_settlement_count: int
    vas_settlement_count: int
    collections_count: int
    accounts_with_debt: int
    accounts_count: int
    aging: list[FinanceAgingBucketOut] = Field(default_factory=list)
    by_kind: list[FinanceKindBreakdownOut] = Field(default_factory=list)
    by_tariff: list[FinanceTariffBreakdownOut] = Field(default_factory=list)
    by_role: list[FinanceRoleBreakdownOut] = Field(default_factory=list)
    accounts: list[FinanceAccountSummaryOut] = Field(default_factory=list)
    recent_collections: list[CommissionCollectionOut] = Field(default_factory=list)
    monthly: list[FinanceMonthlyPointOut] = Field(default_factory=list)
