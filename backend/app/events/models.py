from datetime import datetime
from typing import Any
from uuid import uuid4

from sqlalchemy import DateTime, Integer, JSON, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class StoredEvent(Base):
    """Registro inmutable de eventos; la versión ordena cada agregado."""

    __tablename__ = "event_store"
    __table_args__ = (
        UniqueConstraint("aggregate_type", "aggregate_id", "version", name="uq_event_stream_version"),
        UniqueConstraint("idempotency_key", name="uq_event_store_idempotency_key"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    aggregate_type: Mapped[str] = mapped_column(String(80), index=True)
    aggregate_id: Mapped[str] = mapped_column(String(120), index=True)
    event_type: Mapped[str] = mapped_column(String(100), index=True)
    version: Mapped[int] = mapped_column(Integer)
    actor_id: Mapped[str] = mapped_column(String(120), index=True)
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)
    payload: Mapped[dict[str, Any]] = mapped_column(JSON)
    metadata_json: Mapped[dict[str, Any]] = mapped_column("metadata", JSON, default=dict)
    idempotency_key: Mapped[str | None] = mapped_column(String(180), nullable=True)


class ShipmentProjection(Base):
    """Proyección de lectura; se puede reconstruir reproduciendo event_store."""

    __tablename__ = "shipment_projection"

    shipment_id: Mapped[str] = mapped_column(String(120), primary_key=True)
    status: Mapped[str] = mapped_column(String(40), default="creado", index=True)
    sender_id: Mapped[str] = mapped_column(String(120), index=True)
    carrier_id: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    recipient_id: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    state: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    version: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
