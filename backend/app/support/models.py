from datetime import date, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import Boolean, CheckConstraint, Date, DateTime, ForeignKey, Index, Integer, JSON, String, Text, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class SupportSettings(Base):
    __tablename__ = "support_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    support_email: Mapped[str] = mapped_column(String(254), nullable=False, default="", server_default="")
    updated_by: Mapped[str | None] = mapped_column(String(36), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class SupportTicket(Base):
    __tablename__ = "support_tickets"
    __table_args__ = (
        CheckConstraint("scope IN ('process', 'outside')", name="ck_support_tickets_scope"),
        CheckConstraint(
            "status IN ('abierto', 'en_proceso', 'resuelto', 'cerrado')",
            name="ck_support_tickets_status",
        ),
        CheckConstraint(
            "priority IN ('baja', 'media', 'alta', 'critica')",
            name="ck_support_tickets_priority",
        ),
        Index("ix_support_tickets_requester_created", "requester_id", "created_at"),
        Index("ix_support_tickets_status_created", "status", "created_at"),
        Index("ix_support_tickets_scope_created", "scope", "created_at"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, index=True)
    requester_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="NO ACTION"), nullable=False, index=True
    )
    requester_name: Mapped[str] = mapped_column(String(160), nullable=False)
    requester_email: Mapped[str] = mapped_column(String(254), nullable=False)
    requester_role: Mapped[str] = mapped_column(String(40), nullable=False)
    scope: Mapped[str] = mapped_column(String(16), nullable=False, default="process", server_default="process")
    process_node: Mapped[str | None] = mapped_column(String(64), nullable=True)
    process_node_label: Mapped[str] = mapped_column(String(180), nullable=False, default="", server_default="")
    description: Mapped[str] = mapped_column(Text(), nullable=False)
    incident_date: Mapped[date] = mapped_column(Date, nullable=False)
    involved_people: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="abierto", server_default="abierto", index=True)
    priority: Mapped[str] = mapped_column(String(16), nullable=False, default="media", server_default="media", index=True)
    assigned_to_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    assigned_to_name: Mapped[str | None] = mapped_column(String(160), nullable=True)
    requester_notified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    admin_notified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    email_status: Mapped[str] = mapped_column(String(16), nullable=False, default="pending", server_default="pending")
    email_error: Mapped[str] = mapped_column(Text(), nullable=False, default="", server_default="")
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


class SupportTicketComment(Base):
    __tablename__ = "support_ticket_comments"
    __table_args__ = (Index("ix_support_ticket_comments_ticket_created", "ticket_id", "created_at"),)

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    ticket_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("support_tickets.id", ondelete="CASCADE"), nullable=False, index=True
    )
    author_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="NO ACTION"), nullable=False
    )
    author_name: Mapped[str] = mapped_column(String(160), nullable=False)
    author_role: Mapped[str] = mapped_column(String(40), nullable=False)
    body: Mapped[str] = mapped_column(Text(), nullable=False)
    is_internal: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class SupportTicketHistory(Base):
    __tablename__ = "support_ticket_history"
    __table_args__ = (Index("ix_support_ticket_history_ticket_created", "ticket_id", "created_at"),)

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    ticket_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("support_tickets.id", ondelete="CASCADE"), nullable=False, index=True
    )
    actor_id: Mapped[UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    actor_name: Mapped[str] = mapped_column(String(160), nullable=False)
    event_type: Mapped[str] = mapped_column(String(32), nullable=False)
    from_value: Mapped[str] = mapped_column(String(160), nullable=False, default="", server_default="")
    to_value: Mapped[str] = mapped_column(String(160), nullable=False, default="", server_default="")
    detail: Mapped[str] = mapped_column(Text(), nullable=False, default="", server_default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
