from datetime import datetime
from uuid import UUID

from sqlalchemy import DateTime, ForeignKey, Index, SmallInteger, Text, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class ShipmentRatingRecord(Base):
    __tablename__ = "shipment_ratings"
    __table_args__ = (
        UniqueConstraint(
            "shipment_id",
            "rater_id",
            "rated_user_id",
            name="uq_shipment_rating_rater_target",
        ),
        Index("ix_shipment_ratings_rated_user", "rated_user_id"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True)
    shipment_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("shipments.id", ondelete="CASCADE")
    )
    rater_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="NO ACTION")
    )
    rated_user_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="NO ACTION")
    )
    punctuality: Mapped[int] = mapped_column(SmallInteger)
    package_condition: Mapped[int] = mapped_column(SmallInteger)
    communication: Mapped[int] = mapped_column(SmallInteger)
    comment: Mapped[str] = mapped_column(Text(), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
