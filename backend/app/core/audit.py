"""Registro de auditoría en formato JSON con rotación de archivos."""

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from logging.handlers import RotatingFileHandler
from pathlib import Path
from typing import Any

from fastapi import Request

from app.core.config import BACKEND_DIR, settings

_AUDIT_LOGGER_NAME = "audit.events"
_audit_logger = logging.getLogger(_AUDIT_LOGGER_NAME)
_audit_logger.setLevel(logging.INFO)
_audit_logger.propagate = False


def _configure_logger() -> None:
    if _audit_logger.handlers:
        return

    formatter = logging.Formatter("%(message)s")
    path = Path(settings.audit_log_path)
    if not path.is_absolute():
        path = BACKEND_DIR / path

    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        file_handler = RotatingFileHandler(
            path,
            maxBytes=5_000_000,
            backupCount=5,
            encoding="utf-8",
        )
        file_handler.setFormatter(formatter)
        _audit_logger.addHandler(file_handler)
    except OSError:
        # La aplicación sigue funcionando aunque el archivo no sea escribible.
        _audit_logger.exception("No fue posible abrir el archivo de auditoría")

    console_handler = logging.StreamHandler()
    console_handler.setFormatter(logging.Formatter("%(asctime)s AUDIT %(message)s"))
    _audit_logger.addHandler(console_handler)


_configure_logger()


def audit_event(action: str, outcome: str, **fields: Any) -> None:
    record = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "action": action,
        "outcome": outcome,
        **fields,
    }
    try:
        _audit_logger.info(json.dumps(record, ensure_ascii=False, default=str))
    except Exception:
        _audit_logger.exception("No fue posible escribir el registro de auditoría")


def get_client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"
