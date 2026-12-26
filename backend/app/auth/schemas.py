from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.core.address_validation import validate_address_with_location
from app.vehicles.schemas import CarrierVehicleCommand

UsageType = Literal["personal", "empresarial"]


class RegistrationLocationCommand(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    accuracy_m: float | None = Field(default=None, ge=0, le=100_000)
    captured_at: datetime | None = None


class LoginCommand(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=1024)


def _validate_strong_password(value: str) -> str:
    has_upper = any(character.isupper() for character in value)
    has_lower = any(character.islower() for character in value)
    has_digit = any(character.isdigit() for character in value)
    has_special = any(not character.isalnum() for character in value)
    if not (has_upper and has_lower and has_digit and has_special):
        raise ValueError(
            "La nueva contraseña debe incluir mayúscula, minúscula, número y carácter especial"
        )
    return value


class ChangePasswordCommand(BaseModel):
    current_password: str = Field(min_length=1, max_length=1024)
    new_password: str = Field(min_length=8, max_length=1024)

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, value: str) -> str:
        return _validate_strong_password(value)


class ForgotPasswordCommand(BaseModel):
    email: str = Field(min_length=3, max_length=254)


class ResetPasswordCommand(BaseModel):
    token: str = Field(min_length=10, max_length=4096)
    new_password: str = Field(min_length=8, max_length=1024)

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, value: str) -> str:
        return _validate_strong_password(value)


class SelectProfileCommand(BaseModel):
    selection_token: str = Field(min_length=20)
    profile_id: str = Field(min_length=1, max_length=64)


class RegistrationPolicyOut(BaseModel):
    is_guest: bool


class RegisterCommand(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: str = Field(min_length=3, max_length=254)
    phone: str = Field(default="", max_length=32)
    company: str = Field(default="", max_length=160)
    address: str = Field(min_length=5, max_length=250)
    role: Literal["remitente", "transportista", "receptor"]
    usage_type: UsageType
    account_type: Literal["freemium", "premium"] = "freemium"
    city_id: str = Field(default="BOG", min_length=2, max_length=8)
    password: str = Field(min_length=8, max_length=1024)
    terms_accepted: bool
    registration_location: RegistrationLocationCommand
    photo_data_url: str | None = Field(default=None, max_length=8_000_000)
    vehicles: list[CarrierVehicleCommand] = Field(default_factory=list)
    referral_email: str | None = Field(default=None, max_length=254)
    confirm_outside_zone: bool = False

    @field_validator("referral_email")
    @classmethod
    def normalize_referral_email(cls, value: str | None) -> str | None:
        if value is None:
            return None
        email = value.strip().lower()
        return email or None

    @field_validator("photo_data_url")
    @classmethod
    def validate_photo_data_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        photo = value.strip()
        return photo or None

    @field_validator("address")
    @classmethod
    def validate_address(cls, value: str) -> str:
        address = value.strip()
        if len(address) < 5:
            raise ValueError("La dirección debe tener al menos 5 caracteres")
        return validate_address_with_location(address)

    @model_validator(mode="after")
    def validate_business_fields(self) -> "RegisterCommand":
        if self.usage_type != "empresarial":
            return self
        if not self.company.strip():
            raise ValueError("La empresa es obligatoria para el uso empresarial")
        if not self.phone.strip():
            raise ValueError("El teléfono es obligatorio para el uso empresarial")
        return self

    @model_validator(mode="after")
    def validate_carrier_vehicles(self) -> "RegisterCommand":
        if self.role != "transportista":
            if self.vehicles:
                raise ValueError("Solo los transportistas pueden registrar vehículos")
            return self
        if not self.vehicles:
            raise ValueError("Registra al menos un vehículo para crear la cuenta de transportista")
        plates = [vehicle.plate for vehicle in self.vehicles]
        if len(plates) != len(set(plates)):
            raise ValueError("No se puede registrar la misma placa dos veces")
        return self


class AuthenticatedUser(BaseModel):
    id: str
    email: str
    name: str
    role: str
    is_admin: bool = False
    usage_type: str = "personal"
    account_type_id: int = 1
    account_type: str = "Freemium"
    is_verified: bool = True
    islocal: bool = False
    requires_email_validation: bool = False


class ProfileOption(BaseModel):
    id: str
    email: str
    name: str
    role: str
    usage_type: str
    account_type_id: int = 1
    account_type: str = "Freemium"
    company: str


class LoginResult(BaseModel):
    access_token: str | None = None
    token_type: str = "bearer"
    expires_in: int
    user: AuthenticatedUser | None = None
    requires_profile_selection: bool = False
    selection_token: str | None = None
    profiles: list[ProfileOption] = Field(default_factory=list)
    circulo_confianza_message: str | None = None


class UserProfileOut(BaseModel):
    id: str
    email: str
    name: str
    phone: str
    company: str
    address: str
    city: str
    country: str
    city_id: str
    usage_type: str
    islocal: bool = False
    account_type_id: int = 1
    account_type: str = "Freemium"
    role: str
    rating_avg: float
    rating_count: int
    photo_url: str | None = None
    created_at: datetime
    shipments_count: int


class UserProfileUpdateCommand(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    phone: str | None = Field(default=None, max_length=32)
    company: str | None = Field(default=None, max_length=160)
    address: str | None = Field(default=None, min_length=5, max_length=250)
    city_id: str | None = Field(default=None, min_length=2, max_length=8)
    photo_data_url: str | None = Field(default=None, max_length=8_000_000)

    @field_validator("photo_data_url")
    @classmethod
    def validate_photo_data_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        photo = value.strip()
        return photo or None

    @field_validator("address")
    @classmethod
    def validate_address(cls, value: str | None) -> str | None:
        if value is None:
            return value
        address = value.strip()
        if len(address) < 5:
            raise ValueError("La dirección debe tener al menos 5 caracteres")
        return validate_address_with_location(address)
