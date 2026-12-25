from datetime import datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    false,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base
from app.locations.models import City
from app.profiles.models import Profile  # noqa: F401 - registra la tabla referenciada por users.role


class AccountType(Base):
    __tablename__ = "account_types"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(40), unique=True)
    description: Mapped[str] = mapped_column(String(250), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class AppUser(Base):
    __tablename__ = "users"
    __table_args__ = (
        UniqueConstraint("email", "role", name="uq_users_email_role"),
        CheckConstraint("rating_count >= 0", name="users_rating_count_check"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    email: Mapped[str] = mapped_column(String(254))
    name: Mapped[str] = mapped_column(String(160))
    password_hash: Mapped[str] = mapped_column("password", String(128))
    role: Mapped[str] = mapped_column(
        String(20),
        ForeignKey("profiles.database_role", name="fk_users_role_profiles_database_role"),
    )
    company: Mapped[str] = mapped_column(String(160))
    phone: Mapped[str] = mapped_column(String(32))
    photo_path: Mapped[str] = mapped_column(String(500), default="", server_default="")
    address: Mapped[str] = mapped_column(String(250), default="")
    city: Mapped[str] = mapped_column(String(120), default="")
    country: Mapped[str] = mapped_column(String(120), default="")
    city_id: Mapped[str] = mapped_column(
        String(8), ForeignKey("cities.code", ondelete="RESTRICT"), default="BOG", server_default="BOG", index=True
    )
    usage_type: Mapped[str] = mapped_column(String(20), default="personal", server_default="personal")
    account_type_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("account_types.id", ondelete="RESTRICT"), default=1, server_default="1", index=True
    )
    city_record: Mapped[City] = relationship(lazy="joined")
    account_type_record: Mapped[AccountType] = relationship(lazy="joined")
    bc_node_id: Mapped[str] = mapped_column(String(160))
    public_key_b64: Mapped[str] = mapped_column(Text())
    rating_avg: Mapped[Decimal] = mapped_column(Numeric(3, 2))
    rating_count: Mapped[int] = mapped_column(Integer)
    is_active: Mapped[bool] = mapped_column(Boolean)
    is_staff: Mapped[bool] = mapped_column(Boolean)
    is_superuser: Mapped[bool] = mapped_column(Boolean)
    is_verified: Mapped[bool] = mapped_column(Boolean)
    islocal: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    token_version: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    bids_blocked: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    bids_blocked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    bids_blocked_reason: Mapped[str] = mapped_column(String(255), default="", server_default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    last_login: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class UserRegistrationLocation(Base):
    """Ubicación GPS desde la que se creó la cuenta de un usuario."""

    __tablename__ = "userRegistrationLocation"
    __table_args__ = (UniqueConstraint("user_id", name="uq_userRegistrationLocation_user"),)

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
    )
    latitude: Mapped[Decimal] = mapped_column(Numeric(10, 7))
    longitude: Mapped[Decimal] = mapped_column(Numeric(10, 7))
    accuracy_m: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    captured_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
