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
_URBAN_ADDRESS_PATTERN = re.compile(
    r"^(?:CL|KR|AV|DG|TV|AU|AK|AC|CT|CQ|CV)"
    rf"(?:\s+{_ADDRESS_TOKEN}){{1,3}}"
    r"\s*(?:#|No\.?)\s*"
    r"(?:\d+[A-Za-z]?|Km\s*\d+)"
    r"(?:\s*-\s*\d+[A-Za-z]?)?"
    r"(?:\s+(?:N|S|E|W|BIS|Bis))?$",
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
