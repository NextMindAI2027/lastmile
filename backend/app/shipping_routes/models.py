"""Rutas de envío con varios destinatarios y varios paquetes."""

from datetime import datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base


class ShippingRoute(Base):
    __tablename__ = "shipping_routes"
    __table_args__ = (
        UniqueConstraint("code", name="shipping_routes_code_key"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    code: Mapped[str] = mapped_column(String(16), index=True)
    sender_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), index=True
    )
    status: Mapped[str] = mapped_column(String(24), default="EN_PUJA")
    carrier_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "users.id",
            name="fk_shipping_routes_carrier_id",
            ondelete="RESTRICT",
        ),
        nullable=True,
        index=True,
    )
    origin_contact: Mapped[str] = mapped_column(String(160), default="")
    origin_phone: Mapped[str] = mapped_column(String(40), default="")
    origin_department: Mapped[str] = mapped_column(String(100))
    origin_city: Mapped[str] = mapped_column(String(120))
    origin_address_line: Mapped[str] = mapped_column(Text())
    payment_timing: Mapped[str] = mapped_column(String(24), default="contra_entrega")
    payment_method: Mapped[str] = mapped_column(String(24), default="efectivo")
    payment_provider: Mapped[str] = mapped_column(String(24), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    recipients: Mapped[list["ShippingRouteRecipient"]] = relationship(
        back_populates="route",
        cascade="all, delete-orphan",
        order_by="ShippingRouteRecipient.position",
    )


class ShippingRouteRecipient(Base):
    __tablename__ = "shipping_route_recipients"

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    route_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("shipping_routes.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(160))
    email: Mapped[str] = mapped_column(String(254), default="")
    phone: Mapped[str] = mapped_column(String(40), default="")
    department: Mapped[str] = mapped_column(String(100))
    city: Mapped[str] = mapped_column(String(120))
    address_line: Mapped[str] = mapped_column(Text())
    position: Mapped[int] = mapped_column(Integer, default=0)
    pickup_qr_token_hash: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    pickup_qr_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    pickup_qr_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    route: Mapped[ShippingRoute] = relationship(back_populates="recipients")
    packages: Mapped[list["ShippingRoutePackage"]] = relationship(
        back_populates="recipient",
        cascade="all, delete-orphan",
        order_by="ShippingRoutePackage.position",
    )


class ShippingRoutePackage(Base):
    __tablename__ = "shipping_route_packages"

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    route_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("shipping_routes.id", ondelete="CASCADE"), index=True
    )
    recipient_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("shipping_route_recipients.id", ondelete="CASCADE"),
        index=True,
    )
    shipment_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("shipments.id", ondelete="CASCADE"), unique=True
    )
    position: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    recipient: Mapped[ShippingRouteRecipient] = relationship(back_populates="packages")

class ShippingRouteBid(Base):
    __tablename__ = "shipping_route_bids"
    __table_args__ = (
        UniqueConstraint("route_id", "carrier_id", name="uq_shipping_route_bids_route_carrier"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    route_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("shipping_routes.id", ondelete="CASCADE"), index=True
    )
    carrier_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), index=True
    )
    total_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    currency: Mapped[str] = mapped_column(String(3), default="COP")
    status: Mapped[str] = mapped_column(String(20), default="OFRECIDA")
    note: Mapped[str] = mapped_column(Text(), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    deliveries: Mapped[list["ShippingRouteBidDelivery"]] = relationship(
        back_populates="bid", cascade="all, delete-orphan"
    )
    trip_deliveries: Mapped[list["ShippingRouteBidTrip"]] = relationship(
        back_populates="bid", cascade="all, delete-orphan"
    )


class ShippingRouteBidTrip(Base):
    __tablename__ = "shipping_route_bid_trips"
    __table_args__ = (
        UniqueConstraint("bid_id", "package_id", name="uq_route_bid_trip_package"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    bid_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("shipping_route_bids.id", ondelete="CASCADE"), index=True
    )
    package_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("shipping_route_packages.id", ondelete="CASCADE"),
        index=True,
    )
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))

    bid: Mapped[ShippingRouteBid] = relationship(back_populates="trip_deliveries")


class ShippingRouteBidDelivery(Base):
    __tablename__ = "shipping_route_bid_deliveries"
    __table_args__ = (
        UniqueConstraint("bid_id", "recipient_id", name="uq_route_bid_delivery_recipient"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    bid_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("shipping_route_bids.id", ondelete="CASCADE"), index=True
    )
    recipient_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("shipping_route_recipients.id", ondelete="CASCADE"),
        index=True,
    )
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))

    bid: Mapped[ShippingRouteBid] = relationship(back_populates="deliveries")
