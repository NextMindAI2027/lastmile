from pydantic import BaseModel


class CountryOut(BaseModel):
    code: str
    name: str


class CityOut(BaseModel):
    id: str
    name: str
    country_code: str
