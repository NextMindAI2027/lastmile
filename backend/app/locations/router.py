from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.locations.models import City, Country
from app.locations.schemas import CityOut, CountryOut

router = APIRouter(prefix="/locations", tags=["ubicaciones"])


@router.get("/countries", response_model=list[CountryOut])
def list_countries(db: Session = Depends(get_db)) -> list[CountryOut]:
    countries = db.scalars(
        select(Country).where(Country.is_active.is_(True)).order_by(Country.name)
    ).all()
    return [CountryOut(code=country.code, name=country.name) for country in countries]


@router.get("/cities", response_model=list[CityOut])
def list_cities(
    country_code: str = Query(default="CO", min_length=2, max_length=2),
    db: Session = Depends(get_db),
) -> list[CityOut]:
    cities = db.scalars(
        select(City)
        .join(Country, Country.code == City.country_code)
        .where(
            City.country_code == country_code.upper(),
            City.is_active.is_(True),
            Country.is_active.is_(True),
        )
        .order_by(City.name)
    ).all()
    return [CityOut(id=city.code, name=city.name, country_code=city.country_code) for city in cities]
