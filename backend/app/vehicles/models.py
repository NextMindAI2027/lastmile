from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Numeric, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base

VEHICLE_TYPES = (
    "camioneta",
    "camion",
    "tractomula",
    "furgon",
    "moto",
    "van",
    "otro",
)
VEHICLE_TYPE_SQL = ", ".join(f"'{vehicle_type}'" for vehicle_type in VEHICLE_TYPES)


class CarrierVehicle(Base):
    __tablename__ = "carrier_vehicles"
    __table_args__ = (
        CheckConstraint(
            f"vehicle_type IN ({VEHICLE_TYPE_SQL})",
            name="ck_carrier_vehicles_type",
        ),
        CheckConstraint("capacity_kg > 0", name="ck_carrier_vehicles_capacity"),
        CheckConstraint(
            "(driver_name IS NULL AND driver_document IS NULL AND driver_phone IS NULL "
            "AND driver_license IS NULL) OR (driver_name IS NOT NULL "
            "AND driver_document IS NOT NULL AND driver_phone IS NOT NULL "
            "AND driver_license IS NOT NULL)",
            name="ck_carrier_vehicles_driver",
        ),
        CheckConstraint(
            "(helper_name IS NULL AND helper_document IS NULL AND helper_phone IS NULL) "
            "OR (helper_name IS NOT NULL AND helper_document IS NOT NULL "
            "AND helper_phone IS NOT NULL)",
            name="ck_carrier_vehicles_helper",
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    carrier_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
    )
    vehicle_type: Mapped[str] = mapped_column(String(20))
    plate: Mapped[str] = mapped_column(String(10), unique=True)
    capacity_kg: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    model: Mapped[str] = mapped_column(String(80))
    driver_name: Mapped[str | None] = mapped_column(String(180), nullable=True)
    driver_document: Mapped[str | None] = mapped_column(String(40), nullable=True)
    driver_phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    driver_license: Mapped[str | None] = mapped_column(String(40), nullable=True)
    helper_name: Mapped[str | None] = mapped_column(String(180), nullable=True)
    helper_document: Mapped[str | None] = mapped_column(String(40), nullable=True)
    helper_phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    helper_license: Mapped[str | None] = mapped_column(String(40), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
