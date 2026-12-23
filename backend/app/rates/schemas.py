from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

RateUsage = Literal["empresarial", "personal"]
RateAccount = Literal["freemium", "premium"]
RateCategory = Literal["comision", "vas", "suscripcion", "publicidad"]
ChargeType = Literal["fijo", "porcentaje", "mensual", "por_envio"]
TrmSource = Literal["auto", "manual", "error"]


class RateModel(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="forbid")


class RateTariff(RateModel):
    id: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=180)
    value: float = Field(ge=0)
    type: ChargeType
    desc: str = Field(default="", max_length=1000)
    active: bool = True
    free_limit: int = Field(default=2, ge=0, le=10_000, alias="freeLimit")


class RateCategoryTariffs(RateModel):
    comision: list[RateTariff] = Field(default_factory=list)
    vas: list[RateTariff] = Field(default_factory=list)
    suscripcion: list[RateTariff] = Field(default_factory=list)
    publicidad: list[RateTariff] = Field(default_factory=list)


class RateAccountTariffs(RateModel):
    freemium: RateCategoryTariffs
    premium: RateCategoryTariffs


class RateManagementData(RateModel):
    empresarial: RateAccountTariffs
    personal: RateAccountTariffs


class RateCurrencyState(RateModel):
    currency: Literal["USD", "COP"]
    trm: float = Field(gt=0)
    trm_source: TrmSource = Field(alias="trmSource")
    trm_last_update: str | None = Field(default=None, alias="trmLastUpdate")


class RateDefaultRow(RateModel):
    id: str = Field(min_length=1, max_length=120)
    usage: RateUsage
    account: RateAccount
    category: RateCategory
    tariff_name: str = Field(alias="tariffName", min_length=1, max_length=180)


class RateManagementState(RateModel):
    data: RateManagementData
    currency: RateCurrencyState
    projections: dict[str, float] = Field(default_factory=dict)
    checked: list[str] = Field(default_factory=list)
    assignments: dict[str, list[str]] = Field(default_factory=dict)
    default_rates: list[RateDefaultRow] = Field(
        default_factory=list,
        alias="defaultRates",
        serialization_alias="defaultRates",
    )

    @field_validator("projections")
    @classmethod
    def validate_projections(cls, value: dict[str, float]) -> dict[str, float]:
        for key, amount in value.items():
            if not key.strip():
                raise ValueError("Las claves de proyección no pueden estar vacías")
            if not (amount > 0):
                raise ValueError("Las proyecciones deben ser mayores que cero")
        return value

    @field_validator("assignments")
    @classmethod
    def validate_assignments(cls, value: dict[str, list[str]]) -> dict[str, list[str]]:
        for user_id, keys in value.items():
            if not user_id.strip():
                raise ValueError("Las asignaciones deben tener un usuario válido")
            if any(not key.strip() for key in keys):
                raise ValueError("Las claves de tarifa asignadas no pueden estar vacías")
        return value


class RateSettingsRead(RateModel):
    configured: bool
    state: RateManagementState | None = None
    schema_version: int | None = None
    updated_at: datetime | None = None
    updated_by: str | None = None


class UserRateItemOut(BaseModel):
    id: str
    category: RateCategory
    name: str
    value: float
    type: ChargeType
    desc: str = ""
    active: bool = True
    free_limit: int = 0
    source: Literal["assigned", "default"]


class UserRatesRead(BaseModel):
    configured: bool
    usage: RateUsage
    account: RateAccount
    currency: Literal["USD", "COP"]
    trm: float
    trm_source: TrmSource
    trm_last_update: str | None = None
    items: list[UserRateItemOut]
