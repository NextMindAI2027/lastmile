from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
    Uuid,
    func,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class NotificationRead(Base):
    """Marca de lectura por usuario y notificación.

    Las notificaciones se derivan de datos reales (historial de estados, pujas e
    incidencias); esta tabla solo recuerda cuáles ya vio cada usuario.
    """

    __tablename__ = "notification_reads"
    __table_args__ = (
        UniqueConstraint("user_id", "notification_id", name="uq_notification_read"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String(36), index=True)
    notification_id: Mapped[str] = mapped_column(String(120), index=True)
    read_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class NotificationType(Base):
    """Catálogo de notificaciones del proceso de envío configurables por el usuario."""

    __tablename__ = "notification_types"

    code: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(String(300), default="", server_default="")
    category: Mapped[str] = mapped_column(String(40), default="envíos", server_default="envíos")
    in_app_enabled: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default=true()
    )
    email_enabled: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default=true()
    )
    default_enabled: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default=true()
    )
    sort_order: Mapped[int] = mapped_column(Integer, default=0, server_default="0")


class UserNotificationSetting(Base):
    """Preferencia por usuario para cada tipo de notificación."""

    __tablename__ = "user_notification_settings"

    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    notification_code: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("notification_types.code", ondelete="CASCADE"),
        primary_key=True,
    )
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
