"""Estándar compartido para validar direcciones colombianas."""
from __future__ import annotations

import re
from unicodedata import normalize as unicode_normalize

MAX_ADDRESS_LINE_LENGTH = 300
ADDRESS_FORMAT_HINT = "Ej: CL 100 # 15-20"
ADDRESS_FORMAT_MESSAGE = (
    "Ingresa una dirección válida. "
    "Usa el estándar colombiano: CL 100 # 15-20."
)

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

STREET_TYPE_ALIASES = {
    "CALLE": "CL",
    "CLL": "CL",
    "CL": "CL",
    "CARRERA": "KR",
    "CRA": "KR",
    "CR": "KR",
    "KRA": "KR",
    "KR": "KR",
    "AVENIDA": "AV",
    "AV": "AV",
    "DIAGONAL": "DG",
    "DG": "DG",
    "TRANSVERSAL": "TV",
    "TV": "TV",
    "AUTOPISTA": "AU",
    "AU": "AU",
    "AK": "AK",
    "AC": "AC",
    "CARRETERA": "CT",
    "CT": "CT",
    "CIRCULAR": "CQ",
    "CQ": "CQ",
    "CAMINO": "CAM",
    "CAM": "CAM",
    "KILOMETRO": "KM",
    "KM": "KM",
    "BARRIO": "BQ",
    "BQ": "BQ",
    "MANZANA": "MZ",
    "MZ": "MZ",
    "INTERIOR": "IN",
    "IN": "IN",
    "CIRCUNVALAR": "CV",
    "CV": "CV",
}

_ADDRESS_TOKEN = r"[A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ]+"
_ADDRESS_COMPLEMENT_CODES = (
    r"APARTAMENTO|INTERIOR|TORRE|BLOQUE|MANZANA|LOTE|LOCAL|OFICINA|PISO|"
    r"AP|IN|TO|BL|MZ|LT|LC|OF|PI"
)
_ADDRESS_NUMBER_PART = r"[A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ]{1,6}"
_ADDRESS_NUMBER_SUFFIX = (
    rf"(?:\s+(?!(?:{_ADDRESS_COMPLEMENT_CODES})\b)(?:[A-Za-z]{{1,2}}|BIS))?"
)
_ADDRESS_COMPLEMENT = (
    rf"(?:\s+(?:{_ADDRESS_COMPLEMENT_CODES})\s*[A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ]{{1,6}})"
)
_URBAN_ADDRESS_PATTERN = re.compile(
    r"^(?:CL|KR|AV|DG|TV|AU|AK|AC|CT|CQ|CV)"
    rf"(?:\s+{_ADDRESS_TOKEN}){{1,3}}"
    r"\s*(?:#|No\.?)\s*"
    r"(?:Km\s*)?"
    rf"{_ADDRESS_NUMBER_PART}"
    r"(?:\s+(?:[A-Za-z]{1,2}|BIS))?"
    rf"(?:\s*-\s*{_ADDRESS_NUMBER_PART}{_ADDRESS_NUMBER_SUFFIX})*"
    r"(?:\s+(?:N|S|E|W|BIS|Bis))?"
    rf"{_ADDRESS_COMPLEMENT}?$",
    re.IGNORECASE,
)
_RURAL_ADDRESS_PATTERN = re.compile(
    rf"^(?:CAM|KM|BQ|MZ|IN)(?:\s+{_ADDRESS_TOKEN}){{1,6}}$",
    re.IGNORECASE,
)
_CONTROL_CHARS_PATTERN = re.compile(r"[\x00-\x1f\x7f]")


def collapse_whitespace(value: str) -> str:
    return re.sub(r"\s+", " ", value.strip())


def normalized_key(value: str) -> str:
    without_accents = "".join(
        character
        for character in unicode_normalize("NFD", value)
        if character.isascii()
    )
    return collapse_whitespace(without_accents).upper()


def address_line_from_text(value: str) -> str:
    return collapse_whitespace(value).split(",", 1)[0].strip()


def normalize_address_line(value: str) -> str:
    normalized = collapse_whitespace(value)
    if not normalized:
        return ""

    avenue_calle = re.match(r"^avenida\s+calle\b", normalized, re.IGNORECASE)
    if avenue_calle:
        return f"AC {normalized[avenue_calle.end():].strip()}"

    avenue_carrera = re.match(r"^avenida\s+carrera\b", normalized, re.IGNORECASE)
    if avenue_carrera:
        return f"AK {normalized[avenue_carrera.end():].strip()}"

    prefix = re.match(r"^([A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+)\.?\s+", normalized)
    if not prefix:
        return normalized
    token_key = normalized_key(prefix.group(1))
    alias = STREET_TYPE_ALIASES.get(token_key, token_key)
    return f"{alias} {normalized[prefix.end():]}"


def is_valid_address_line(value: str) -> bool:
    if _CONTROL_CHARS_PATTERN.search(value):
        return False
    normalized = normalize_address_line(value)
    if not normalized or len(normalized) > MAX_ADDRESS_LINE_LENGTH:
        return False
    return bool(
        _URBAN_ADDRESS_PATTERN.fullmatch(normalized)
        or _RURAL_ADDRESS_PATTERN.fullmatch(normalized)
    )


def validate_address_string(value: str) -> str:
    if _CONTROL_CHARS_PATTERN.search(value):
        raise ValueError(ADDRESS_FORMAT_MESSAGE)
    normalized = normalize_address_line(address_line_from_text(value))
    if not is_valid_address_line(normalized):
        raise ValueError(ADDRESS_FORMAT_MESSAGE)
    return normalized


_DEPARTMENT_BY_KEY = {
    normalized_key(department): department for department in COLOMBIAN_DEPARTMENTS
}


def canonical_department(value: str | None) -> str | None:
    """Devuelve el nombre canónico del departamento colombiano o None si no es válido."""
    key = normalized_key(value or "")
    if not key:
        return None
    return _DEPARTMENT_BY_KEY.get(key)


def normalize_city_key(value: str | None) -> str:
    """Normaliza una ciudad para comparaciones (sin tildes, mayúsculas ni variantes de Bogotá)."""
    key = normalized_key(value or "")
    compact = key.replace(".", "")
    if compact in {"BOGOTA", "BOGOTA DC"}:
        return "BOGOTA D.C."
    return key


def parse_address_location(value: str | None) -> tuple[str, str] | None:
    """Extrae (ciudad, departamento) de una dirección "línea, ciudad, departamento"."""
    raw = value or ""
    parts = [collapse_whitespace(part) for part in raw.split(",") if part.strip()]
    if len(parts) < 3:
        return None
    city = parts[-2]
    department = _DEPARTMENT_BY_KEY.get(normalized_key(parts[-1]))
    if department is None or not 2 <= len(city) <= 120:
        return None
    return city, department


def validate_address_with_location(value: str) -> str:
    """Valida una dirección completa "línea, ciudad, departamento" y la normaliza."""
    if _CONTROL_CHARS_PATTERN.search(value):
        raise ValueError(ADDRESS_FORMAT_MESSAGE)
    parsed = parse_address_location(value)
    if parsed is None:
        parts = [collapse_whitespace(part) for part in value.split(",") if part.strip()]
        if len(parts) < 3:
            raise ValueError("La dirección debe incluir ciudad y departamento")
        if _DEPARTMENT_BY_KEY.get(normalized_key(parts[-1])) is None:
            raise ValueError("Selecciona un departamento válido de Colombia")
        raise ValueError("Ingresa una ciudad válida")
    city, department = parsed
    parts = [collapse_whitespace(part) for part in value.split(",") if part.strip()]
    normalized_line = validate_address_string(parts[0])
    return f"{normalized_line}, {city}, {department}"
