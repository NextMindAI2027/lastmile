from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class RatingCreateCommand(BaseModel):
    rated_user_id: UUID | None = None
    punctuality: int = Field(ge=1, le=5)
    package_condition: int = Field(ge=1, le=5)
    communication: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=1000)


class RatingRead(BaseModel):
    id: str
    shipment_id: str
    rater_id: str
    rated_user_id: str
    punctuality: int
    package_condition: int
    communication: int
    comment: str
    created_at: datetime
    rating_avg: float
    rating_count: int
