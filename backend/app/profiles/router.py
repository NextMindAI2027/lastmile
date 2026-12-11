from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.db.session import get_db
from app.profiles.models import Profile
from app.profiles.schemas import ProfileRead

router = APIRouter(prefix="/profiles", tags=["perfiles"])


@router.get("", response_model=list[ProfileRead])
def list_profiles(db: Session = Depends(get_db)):
    statement = select(Profile).options(selectinload(Profile.permissions)).order_by(Profile.code)
    return list(db.scalars(statement))
