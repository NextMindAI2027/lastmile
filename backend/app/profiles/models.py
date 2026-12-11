from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base


class Profile(Base):
    __tablename__ = "profiles"
    __table_args__ = (UniqueConstraint("database_role", name="uq_profiles_database_role"),)

    code: Mapped[str] = mapped_column(String(32), primary_key=True)
    database_role: Mapped[str] = mapped_column(String())
    display_name: Mapped[str] = mapped_column(String(80))
    description: Mapped[str] = mapped_column(String(500))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    permissions: Mapped[list["ProfilePermission"]] = relationship(
        back_populates="profile", cascade="all, delete-orphan"
    )


class ProfilePermission(Base):
    __tablename__ = "profile_permissions"

    profile_code: Mapped[str] = mapped_column(
        String(32), ForeignKey("profiles.code", ondelete="CASCADE"), primary_key=True
    )
    permission_code: Mapped[str] = mapped_column(String(100), primary_key=True)
    description: Mapped[str] = mapped_column(String(250))
    profile: Mapped[Profile] = relationship(back_populates="permissions")
