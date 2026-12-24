from __future__ import annotations

from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import (
    JSON,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    Uuid,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class SystemAlarm(Base):
    """Alarma operativa generada durante el proceso de un envío."""

    __tablename__ = "system_alarms"
    __table_args__ = (
        CheckConstraint(
            "priority IN ('Urgente', 'Alta', 'Media', 'Baja')",
            name="ck_system_alarms_priority",
        ),
        Index("ix_system_alarms_created_at", "created_at"),
        Index("ix_system_alarms_shipment_id", "shipment_id"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    priority: Mapped[str] = mapped_column(String(16), nullable=False)
    alarm_type: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text(), nullable=False, default="", server_default="")
    shipment_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("shipments.id", ondelete="SET NULL"),
        nullable=True,
    )
    details: Mapped[dict[str, Any]] = mapped_column(
        JSON,
        nullable=False,
        default=dict,
        server_default=text("'{}'"),
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
