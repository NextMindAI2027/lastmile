from __future__ import annotations

import json
import logging
import os
import re
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

logger = logging.getLogger(__name__)

TIME_ZONE = "America/Bogota"
ROOT_DIR = Path(__file__).resolve().parents[3]
VERSION_FILE = ROOT_DIR / "version.json"
SEMVER_PATTERN = re.compile(r"^(\d+)\.(\d+)\.(\d+)$")
BUILD_DATE_PATTERN = re.compile(r"^\d{4}\.\d{2}\.\d{2}$")
VERSION_PATTERN = re.compile(r"^\d{4}\.\d{2}\.\d{2}_\d+\.\d+\.\d+$")


@dataclass(frozen=True, slots=True)
class VersionInfo:
    version: str
    semantic_version: str
    build_date: str


def _today() -> str:
    now = datetime.now(ZoneInfo(TIME_ZONE))
    return now.strftime("%Y.%m.%d")


def _from_file() -> VersionInfo | None:
    if not VERSION_FILE.is_file():
        return None
    try:
        raw = json.loads(VERSION_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        logger.warning("No fue posible leer version.json para determinar la versión")
        return None
    semantic = str(raw.get("semantic_version") or "").strip()
    build_date = str(raw.get("build_date") or "").strip()
    if not SEMVER_PATTERN.fullmatch(semantic) or not BUILD_DATE_PATTERN.fullmatch(build_date):
        logger.warning("version.json contiene un formato de versión inválido")
        return None
    return VersionInfo(
        version=f"{build_date}_{semantic}",
        semantic_version=semantic,
        build_date=build_date,
    )


def get_version_info() -> VersionInfo:
    override = os.getenv("APP_VERSION", "").strip()
    if override:
        if VERSION_PATTERN.fullmatch(override):
            build_date, semantic = override.split("_", 1)
            return VersionInfo(version=override, semantic_version=semantic, build_date=build_date)
        logger.warning("APP_VERSION no cumple el formato YYYY.MM.DD_X.Y.Z; se usará version.json")

    info = _from_file()
    if info is not None:
        return info
    build_date = _today()
    return VersionInfo(
        version=f"{build_date}_0.0.0",
        semantic_version="0.0.0",
        build_date=build_date,
    )
