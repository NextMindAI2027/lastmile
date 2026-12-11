"""Normalización, validación y persistencia de direcciones de envío."""
from dataclasses import dataclass
from datetime import datetime, timezone
import re
from unicodedata import normalize as unicode_normalize
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.address_validation import ADDRESS_FORMAT_MESSAGE, is_valid_address_line
from app.shipments.models import AddressRecord, ShipmentAddress


COUNTRY_CODE = "CO"
VALIDATED_STATUS = "VALIDATED"
LEGACY_STATUS = "LEGACY"
ORIGIN_KIND = "ORIGIN"
DESTINATION_KIND = "DESTINATION"
SHIPMENT_ADDRESS_KINDS = (ORIGIN_KIND, DESTINATION_KIND)

MAX_CITY_LENGTH = 120
MAX_DEPARTMENT_LENGTH = 100

COLOMBIAN_DEPARTMENTS = (
    "Amazonas",
    "Antioquia",
    "Arauca",
    "Atlántico",
    "Bolívar",
    "Boyacá",
    "Caldas",
    "Caquetá",
    "Casanare",
    "Cauca",
    "Cesar",
    "Chocó",
    "Córdoba",
    "Cundinamarca",
    "Guainía",
    "Guaviare",
    "Huila",
    "La Guajira",
    "Magdalena",
    "Meta",
    "Nariño",
    "Norte de Santander",
    "Putumayo",
    "Quindío",
    "Risaralda",
    "San Andrés y Providencia",
    "Santander",
    "Sucre",
    "Tolima",
    "Valle del Cauca",
    "Vaupés",
    "Vichada",
)


@dataclass(frozen=True)
class ValidatedAddress:
    country_code: str
    department: str
    city: str
    address_line: str
    formatted_address: str
    validation_status: str


def _collapse_whitespace(value: str) -> str:
    return re.sub(r"\s+", " ", value.strip())


def _normalized_key(value: str) -> str:
    without_accents = "".join(
        character
        for character in unicode_normalize("NFD", value)
        if character.isascii()
    )
    return _collapse_whitespace(without_accents).upper()


_DEPARTMENT_BY_KEY = {
    _normalized_key(department): department for department in COLOMBIAN_DEPARTMENTS
}


def format_address(department: str, city: str, address_line: str) -> str:
    return ", ".join(
        part.strip() for part in (address_line, city, department) if part.strip()
    )


def validate_address_data(
    department: str,
    city: str,
    address_line: str,
    country_code: str = COUNTRY_CODE,
) -> ValidatedAddress:
    normalized_country = _normalized_key(country_code)
    if normalized_country != COUNTRY_CODE:
        raise ValueError("Solo se aceptan direcciones de Colombia")

    canonical_department = _DEPARTMENT_BY_KEY.get(_normalized_key(department))
    if canonical_department is None:
        raise ValueError("Selecciona un departamento válido de Colombia")

    normalized_city = _collapse_whitespace(city)
    if not 2 <= len(normalized_city) <= MAX_CITY_LENGTH:
        raise ValueError("Ingresa una ciudad válida")
    if any(character in normalized_city for character in ("\n", "\r", "\x00")):
        raise ValueError("Ingresa una ciudad válida")

    normalized_line = _collapse_whitespace(address_line)
    if not is_valid_address_line(normalized_line):
        raise ValueError(ADDRESS_FORMAT_MESSAGE)

    return ValidatedAddress(
        country_code=COUNTRY_CODE,
        department=canonical_department,
        city=normalized_city,
        address_line=normalized_line,
        formatted_address=format_address(
            canonical_department,
            normalized_city,
            normalized_line,
        ),
        validation_status=VALIDATED_STATUS,
    )


def address_from_text(value: str) -> ValidatedAddress:
    formatted_address = _collapse_whitespace(value)
    parts = [part.strip() for part in formatted_address.split(",") if part.strip()]
    department = parts[-1] if len(parts) >= 3 else ""
    city = parts[-2] if len(parts) >= 3 else ""
    address_line = ", ".join(parts[:-2]) if len(parts) >= 3 else formatted_address

    if department and city and address_line:
        try:
            return validate_address_data(department, city, address_line)
        except ValueError:
            pass

    return ValidatedAddress(
        country_code=COUNTRY_CODE,
        department=department[:MAX_DEPARTMENT_LENGTH],
        city=city[:MAX_CITY_LENGTH],
        address_line=address_line or formatted_address,
        formatted_address=formatted_address,
        validation_status=LEGACY_STATUS,
    )


def persist_shipment_address(
    session: Session,
    shipment_id: UUID,
    kind: str,
    address: ValidatedAddress,
    created_at: datetime | None = None,
) -> AddressRecord:
    if kind not in SHIPMENT_ADDRESS_KINDS:
        raise ValueError(f"Tipo de dirección de envío inválido: {kind}")

    timestamp = created_at or datetime.now(timezone.utc)
    record = session.scalar(
        select(AddressRecord).where(
            AddressRecord.country_code == address.country_code,
            AddressRecord.department == address.department,
            AddressRecord.city == address.city,
            AddressRecord.address_line == address.address_line,
            AddressRecord.validation_status == address.validation_status,
        )
    )
    if record is None:
        record = AddressRecord(
            id=uuid4(),
            country_code=address.country_code,
            department=address.department,
            city=address.city,
            address_line=address.address_line,
            formatted_address=address.formatted_address,
            validation_status=address.validation_status,
            created_at=timestamp,
            updated_at=timestamp,
        )
        session.add(record)
        session.flush()

    session.add(
        ShipmentAddress(
            shipment_id=shipment_id,
            kind=kind,
            address_id=record.id,
            created_at=timestamp,
        )
    )
    return record
