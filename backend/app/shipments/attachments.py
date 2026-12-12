from __future__ import annotations

import re
from datetime import datetime
from uuid import UUID


ATTACHMENT_KINDS = {
    "remision": "REM",
    "factura": "FAC",
    "nota_credito": "NC",
    "otro": "OTR",
}
ATTACHMENT_KIND_LABELS = {
    "remision": "Remisión",
    "factura": "Factura",
    "nota_credito": "Nota Crédito",
    "otro": "Otro",
}
ATTACHMENT_SUFFIXES = {".pdf", ".jpg", ".jpeg", ".png", ".doc", ".docx", ".xls", ".xlsx"}
MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024
MAX_DOCUMENTS_PER_SHIPMENT = 2


def normalize_document_number(value: str) -> str:
    return " ".join((value or "").split())


def assigned_document_name(
    shipment_id: UUID,
    kind: str,
    document_number: str,
    suffix: str,
    uploaded_at: datetime,
) -> str:
    shipment_code = str(shipment_id).split("-", 1)[0].upper()
    type_code = ATTACHMENT_KINDS[kind]
    safe_number = re.sub(r"[^\w-]+", "_", normalize_document_number(document_number)).strip("_")[:80]
    if not safe_number:
        safe_number = "SIN_NUMERO"
    local_uploaded_at = uploaded_at.astimezone() if uploaded_at.tzinfo else uploaded_at
    return f"{shipment_code}_{type_code}_{safe_number}_{local_uploaded_at.strftime('%d-%m-%Y')}{suffix.lower()}"


def valid_attachment_kind(value: str) -> str | None:
    normalized = (value or "").strip().lower()
    return normalized if normalized in ATTACHMENT_KINDS else None


def can_download_attachment(
    kind: str,
    *,
    is_sender: bool,
    is_recipient: bool,
    is_admin: bool = False,
) -> bool:
    """Los documentos del envío solo pueden descargarlos remitente, receptor o administrador."""
    if kind not in ATTACHMENT_KINDS:
        return True
    return is_sender or is_recipient or is_admin
