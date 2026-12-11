import re
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, ValidationInfo, field_validator

VehicleType = Literal[
    "camioneta",
    "camion",
    "tractomula",
    "furgon",
    "moto",
    "van",
    "otro",
]

GENERAL_PLATE_PATTERN = re.compile(r"^[A-Z]{3}[0-9]{3}$")
MOTO_CURRENT_PLATE_PATTERN = re.compile(r"^[A-Z]{3}[0-9]{2}[A-Z]$")
MOTO_LEGACY_PLATE_PATTERN = re.compile(r"^[A-Z]{3}[0-9]{2}$")


def normalize_plate(value: str, vehicle_type: str) -> str:
    compact = re.sub(r"[^A-Za-z0-9]", "", value or "").upper()
    if vehicle_type == "moto":
        if not (
            MOTO_CURRENT_PLATE_PATTERN.fullmatch(compact)
            or MOTO_LEGACY_PLATE_PATTERN.fullmatch(compact)
        ):
            raise ValueError(
                "La placa de una motocicleta debe tener el formato ABC-12D o ABC-12"
            )
    elif not GENERAL_PLATE_PATTERN.fullmatch(compact):
        raise ValueError("La placa de un automotor debe tener el formato ABC-123")
    return f"{compact[:3]}-{compact[3:]}"


class VehicleCrewCommand(BaseModel):
    name: str = Field(min_length=2, max_length=180)
    document: str = Field(min_length=3, max_length=40)
    phone: str = Field(min_length=7, max_length=40)

    @field_validator("name", "document", "phone")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("El campo es obligatorio")
        return cleaned


class VehicleDriverCommand(VehicleCrewCommand):
    license: str = Field(min_length=3, max_length=40)

    @field_validator("license")
    @classmethod
    def strip_license(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("La licencia del conductor es obligatoria")
        return cleaned


class VehicleHelperCommand(VehicleCrewCommand):
    license: str | None = Field(default=None, max_length=40)

    @field_validator("license")
    @classmethod
    def strip_optional_license(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class VehicleCrewOut(BaseModel):
    name: str
    document: str
    phone: str
    license: str | None = None


class CarrierVehicleOut(BaseModel):
    id: UUID
    vehicle_type: VehicleType
    plate: str
    capacity_kg: Decimal
    model: str
    driver: VehicleCrewOut | None = None
    helper: VehicleCrewOut | None = None


class CarrierVehicleCommand(BaseModel):
    vehicle_type: VehicleType
    plate: str
    capacity_kg: Decimal = Field(gt=0, le=100000)
    model: str = Field(min_length=1, max_length=80)
    driver: VehicleDriverCommand | None = None
    helper: VehicleHelperCommand | None = None

    @field_validator("plate")
    @classmethod
    def validate_plate(cls, value: str, info: ValidationInfo) -> str:
        vehicle_type = info.data.get("vehicle_type")
        if vehicle_type is None:
            raise ValueError("Selecciona el tipo de vehículo para validar la placa")
        return normalize_plate(value, vehicle_type)

    @field_validator("model")
    @classmethod
    def strip_model(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("El modelo es obligatorio")
        return cleaned
