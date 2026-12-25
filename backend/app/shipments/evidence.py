import base64
import binascii
import re
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.commissions.service import record_vas_usage
from app.core.config import settings
from app.core.storage import resolve_stored_path, stored_path_for
from app.shipments.models import ShipmentAttachment, ShipmentRecord

MAX_EVIDENCE_BYTES = 6 * 1024 * 1024
DATA_URL_PATTERN = re.compile(
    r"^data:image/(?P<subtype>png|jpeg|jpg|webp);base64,(?P<payload>[A-Za-z0-9+/=\r\n]+)$"
)
EVIDENCE_SUFFIXES = {
    "png": ".png",
    "jpeg": ".jpg",
    "jpg": ".jpg",
    "webp": ".webp",
}
EVIDENCE_CONTENT_TYPES = {
    "png": "image/png",
    "jpeg": "image/jpeg",
    "jpg": "image/jpeg",
    "webp": "image/webp",
}


def _decode_data_url(value: str, label: str) -> tuple[bytes, str, str]:
    match = DATA_URL_PATTERN.match(value.strip())
    if match is None:
        raise HTTPException(
            status_code=422,
            detail=f"La {label} debe ser una imagen PNG, JPG o WEBP válida",
        )
    subtype = match.group("subtype").lower()
    try:
        content = base64.b64decode(match.group("payload"), validate=True)
    except (ValueError, binascii.Error) as exc:
        raise HTTPException(status_code=422, detail=f"La {label} no contiene datos válidos") from exc
    if not content:
        raise HTTPException(status_code=422, detail=f"La {label} está vacía")
    if len(content) > MAX_EVIDENCE_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"La {label} supera el límite de 6 MB",
        )
    return content, EVIDENCE_SUFFIXES[subtype], EVIDENCE_CONTENT_TYPES[subtype]


def _next_stored_name(prefix: str, shipment_id: UUID, suffix: str, start: int, db: Session) -> tuple[str, int]:
    counter = max(1, start)
    while True:
        stored_name = f"{prefix}_{shipment_id}_{counter}{suffix}" if counter > 1 else f"{prefix}_{shipment_id}{suffix}"
        exists = db.scalar(
            select(ShipmentAttachment.id).where(ShipmentAttachment.stored_name == stored_name)
        )
        if not exists and not (settings.documents_path / stored_name).exists():
            return stored_name, counter
        counter += 1


def _store_evidence_file(
    db: Session,
    shipment_id: UUID,
    kind: str,
    label: str,
    data_url: str,
    original_name: str,
    prefix: str,
    index: int = 1,
) -> ShipmentAttachment:
    content, suffix, content_type = _decode_data_url(data_url, label)
    documents_dir = settings.documents_path
    documents_dir.mkdir(parents=True, exist_ok=True)
    stored_name, _ = _next_stored_name(prefix, shipment_id, suffix, index, db)
    absolute_path = documents_dir / stored_name
    try:
        absolute_path.write_bytes(content)
    except OSError as exc:
        raise HTTPException(status_code=500, detail=f"No fue posible guardar la {label}") from exc

    now = datetime.now(timezone.utc)
    record = ShipmentAttachment(
        id=uuid4(),
        shipment_id=shipment_id,
        kind=kind,
        original_name=original_name,
        stored_name=stored_name,
        file_path=stored_path_for(absolute_path),
        content_type=content_type,
        size_bytes=len(content),
        created_at=now,
    )
    db.add(record)
    return record


def store_pickup_evidence_photos(
    db: Session,
    shipment_id: UUID,
    photo_data_urls: list[str],
) -> list[ShipmentAttachment]:
    records: list[ShipmentAttachment] = []
    total = len(photo_data_urls)
    for index, photo_data_url in enumerate(photo_data_urls, start=1):
        original_name = "foto_recogida.jpg" if total == 1 else f"foto_recogida_{index}.jpg"
        records.append(
            _store_evidence_file(
                db,
                shipment_id,
                "foto_recogida",
                "fotografía de recogida",
                photo_data_url,
                original_name,
                "REC",
                index=index,
            )
        )
    return records


def store_pickup_evidence(
    db: Session,
    shipment_id: UUID,
    photo_data_url: str,
) -> ShipmentAttachment:
    return store_pickup_evidence_photos(db, shipment_id, [photo_data_url])[0]


def store_autonomous_pickup_evidence(
    db: Session,
    shipment_id: UUID,
    signature_data_url: str,
    photo_data_urls: list[str],
) -> list[ShipmentAttachment]:
    """Guarda la foto del paquete y la firma de quien entrega en la recogida autónoma."""
    records: list[ShipmentAttachment] = []
    existing_signature = db.scalar(
        select(ShipmentAttachment.id).where(
            ShipmentAttachment.shipment_id == shipment_id,
            ShipmentAttachment.kind == "firma_recogida",
        )
    )
    if existing_signature is None:
        records.append(
            _store_evidence_file(
                db,
                shipment_id,
                "firma_recogida",
                "firma de quien entrega",
                signature_data_url,
                "firma_recogida.png",
                "RFR",
            )
        )
    records.extend(store_pickup_evidence_photos(db, shipment_id, photo_data_urls))
    return records


def ensure_pickup_evidence(db: Session, shipment: ShipmentRecord) -> None:
    """Exige foto y GPS de recogida antes de emitir o usar el QR."""
    if (
        shipment.recogida_evidencia_at is None
        or shipment.recogida_latitud is None
        or shipment.recogida_longitud is None
    ):
        raise HTTPException(
            status_code=409,
            detail="Debes registrar la foto y el GPS de recogida antes de usar el QR",
        )
    photo = db.scalar(
        select(ShipmentAttachment.id).where(
            ShipmentAttachment.shipment_id == shipment.id,
            ShipmentAttachment.kind == "foto_recogida",
        )
    )
    if photo is None:
        raise HTTPException(
            status_code=409,
            detail="La evidencia fotográfica de recogida no está registrada",
        )


def discard_pickup_evidence(db: Session, shipment_id: UUID) -> int:
    """Elimina la fotografía y el registro de evidencia de recogida del envío."""
    records = db.scalars(
        select(ShipmentAttachment).where(
            ShipmentAttachment.shipment_id == shipment_id,
            ShipmentAttachment.kind == "foto_recogida",
        )
    ).all()
    for record in records:
        try:
            resolve_stored_path(record.file_path).unlink(missing_ok=True)
        except OSError:
            pass
        db.delete(record)
    return len(records)


def store_incident_photo(
    db: Session,
    shipment_id: UUID,
    photo_data_url: str,
) -> ShipmentAttachment:
    return _store_evidence_file(
        db,
        shipment_id,
        "foto_incidente",
        "fotografía del incidente",
        photo_data_url,
        "foto_incidente.jpg",
        "INC",
    )


def store_reception_evidence(
    db: Session,
    shipment_id: UUID,
    signature_data_url: str | None,
    photo_data_urls: list[str],
    *,
    actor_id: UUID | None = None,
) -> list[ShipmentAttachment]:
    if not signature_data_url and not photo_data_urls:
        return []

    records: list[ShipmentAttachment] = []
    if signature_data_url:
        existing_signature = db.scalar(
            select(ShipmentAttachment.id).where(
                ShipmentAttachment.shipment_id == shipment_id,
                ShipmentAttachment.kind == "firma",
            )
        )
        if existing_signature is None:
            records.append(
                _store_evidence_file(
                    db,
                    shipment_id,
                    "firma",
                    "firma",
                    signature_data_url,
                    "firma_receptor.png",
                    "FIR",
                )
            )

    existing_photos = int(
        db.scalar(
            select(func.count())
            .select_from(ShipmentAttachment)
            .where(
                ShipmentAttachment.shipment_id == shipment_id,
                ShipmentAttachment.kind == "foto",
            )
        )
        or 0
    )
    shipment = db.get(ShipmentRecord, shipment_id) if photo_data_urls and actor_id is not None else None
    for index, data_url in enumerate(photo_data_urls[:5], start=existing_photos + 1):
        record = _store_evidence_file(
            db,
            shipment_id,
            "foto",
            "fotografía",
            data_url,
            f"foto_receptor_{index}.jpg",
            "FOT",
            index=index,
        )
        records.append(record)
        if shipment is not None and actor_id is not None:
            record_vas_usage(
                db,
                shipment,
                actor_id,
                "evidence",
                reference_id=str(record.id),
            )
    return records
