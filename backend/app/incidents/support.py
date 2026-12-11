from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class IncidentSupportPlanRecord(Base):
    __tablename__ = "incident_support_plans"
    __table_args__ = (
        UniqueConstraint(
            "incident_id",
            name="incident_support_plans_incident_id_key",
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    incident_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("shipment_incidents.id", ondelete="CASCADE"), index=True
    )
    shipment_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("shipments.id", ondelete="CASCADE"), index=True
    )
    created_by: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="NO ACTION"))
    status: Mapped[str] = mapped_column(String(24), default="OPEN")
    severity: Mapped[str] = mapped_column(String(16))
    package_intact: Mapped[bool] = mapped_column(Boolean)
    pickup_address: Mapped[str] = mapped_column(Text())
    pickup_latitude: Mapped[float | None] = mapped_column(Numeric(10, 7), nullable=True)
    pickup_longitude: Mapped[float | None] = mapped_column(Numeric(10, 7), nullable=True)
    destination_address: Mapped[str] = mapped_column(Text())
    recipient_name: Mapped[str] = mapped_column(String(160))
    recipient_phone: Mapped[str] = mapped_column(String(40), default="")
    notes: Mapped[str] = mapped_column(Text(), default="")
    idempotency_key: Mapped[str | None] = mapped_column(String(180), unique=True, nullable=True)
    notified_drivers: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class DriverIncidentNotificationRecord(Base):
    __tablename__ = "driver_incident_notifications"
    __table_args__ = (
        Index("ix_driver_incident_notifications_driver", "driver_id"),
        Index("ix_driver_incident_notifications_plan", "support_plan_id"),
        Index("ix_driver_incident_notifications_shipment", "shipment_id"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    support_plan_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("incident_support_plans.id", ondelete="CASCADE")
    )
    driver_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE")
    )
    shipment_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("shipments.id", ondelete="CASCADE")
    )
    title: Mapped[str] = mapped_column(String(180))
    message: Mapped[str] = mapped_column(Text())
    read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
