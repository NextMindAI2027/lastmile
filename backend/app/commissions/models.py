from datetime import datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class CommissionAccount(Base):
    """Cuenta donde se acumulan las comisiones liquidadas de un usuario."""

    __tablename__ = "commission_accounts"
    __table_args__ = (
        UniqueConstraint("user_id", name="uq_commission_accounts_user"),
        CheckConstraint(
            "status IN ('active', 'suspended', 'closed')",
            name="ck_commission_accounts_status",
        ),
        Index("ix_commission_accounts_status", "status"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="COP", server_default="COP")
    balance: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0"), server_default="0"
    )
    status: Mapped[str] = mapped_column(
        String(16), nullable=False, default="active", server_default="active"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class CommissionSettlement(Base):
    """Liquidación de comisiones de un usuario para un envío."""

    __tablename__ = "commission_settlements"
    __table_args__ = (
        UniqueConstraint(
            "shipment_id",
            "user_id",
            "charge_key",
            name="uq_commission_settlements_shipment_user_key",
        ),
        Index("ix_commission_settlements_kind_settled_at", "charge_kind", "settled_at"),
        Index("ix_commission_settlements_user_settled_at", "user_id", "settled_at"),
        Index("ix_commission_settlements_account_settled_at", "account_id", "settled_at"),
        Index("ix_commission_settlements_status_settled_at", "status", "settled_at"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    account_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("commission_accounts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    shipment_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("shipments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    charge_key: Mapped[str] = mapped_column(
        String(160), nullable=False, default="freight", server_default="freight"
    )
    charge_kind: Mapped[str] = mapped_column(
        String(16), nullable=False, default="freight", server_default="freight"
    )
    vas_service: Mapped[str | None] = mapped_column(String(32), nullable=True)
    payment_timing: Mapped[str] = mapped_column(String(32), nullable=False)
    event: Mapped[str] = mapped_column(String(16), nullable=False)
    freight_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2), nullable=False, default=Decimal("0"), server_default="0"
    )
    freight_currency: Mapped[str] = mapped_column(
        String(3), nullable=False, default="COP", server_default="COP"
    )
    total_amount: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0"), server_default="0"
    )
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="COP", server_default="COP")
    status: Mapped[str] = mapped_column(
        String(16), nullable=False, default="settled", server_default="settled"
    )
    settled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class CommissionVasUsage(Base):
    """Uso de un servicio VAS por envío, con el tope libre vigente al momento."""

    __tablename__ = "commission_vas_usages"
    __table_args__ = (
        UniqueConstraint("shipment_id", "service", "sequence", name="uq_commission_vas_usages_sequence"),
        UniqueConstraint("shipment_id", "service", "reference_id", name="uq_commission_vas_usages_reference"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    shipment_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("shipments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    service: Mapped[str] = mapped_column(String(32), nullable=False)
    sequence: Mapped[int] = mapped_column(Integer, nullable=False)
    reference_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    free_limit: Mapped[int] = mapped_column(Integer, nullable=False, default=2, server_default="2")
    billable: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    tariff_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    tariff_name: Mapped[str | None] = mapped_column(String(180), nullable=True)
    tariff_type: Mapped[str | None] = mapped_column(String(20), nullable=True)
    tariff_value: Mapped[Decimal | None] = mapped_column(Numeric(14, 4), nullable=True)
    amount: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), nullable=False, default=Decimal("0"), server_default="0"
    )
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="COP", server_default="COP")
    settlement_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("commission_settlements.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class CommissionSettlementItem(Base):
    """Detalle de cada tarifa aplicada en una liquidación."""

    __tablename__ = "commission_settlement_items"
    __table_args__ = (
        Index("ix_commission_settlement_items_tariff_name", "tariff_name"),
        Index("ix_commission_settlement_items_tariff_id", "tariff_id"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    settlement_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("commission_settlements.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    tariff_id: Mapped[str] = mapped_column(String(80), nullable=False)
    tariff_name: Mapped[str] = mapped_column(String(180), nullable=False)
    tariff_type: Mapped[str] = mapped_column(String(20), nullable=False)
    tariff_value: Mapped[Decimal] = mapped_column(Numeric(14, 4), nullable=False)
    applied_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="COP", server_default="COP")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class CommissionCollection(Base):
    """Recaudo aplicado a la cartera de una cuenta de comisiones."""

    __tablename__ = "commission_collections"
    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_commission_collections_amount_positive"),
        Index("ix_commission_collections_account_collected_at", "account_id", "collected_at"),
        Index("ix_commission_collections_user_collected_at", "user_id", "collected_at"),
        Index("ix_commission_collections_collected_at", "collected_at"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    account_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("commission_accounts.id", ondelete="CASCADE"),
        nullable=False,
    )
    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="COP", server_default="COP")
    method: Mapped[str] = mapped_column(String(32), nullable=False, default="transferencia")
    reference: Mapped[str | None] = mapped_column(String(120), nullable=True)
    note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    collected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_by: Mapped[str | None] = mapped_column(String(36), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
