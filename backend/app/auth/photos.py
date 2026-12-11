import base64
import binascii
import re
from pathlib import Path
from uuid import UUID

from fastapi import HTTPException

from app.core.config import settings
from app.core.storage import resolve_stored_path, stored_path_for

USER_PHOTOS_DIR = settings.user_photos_path
LEGACY_USER_PHOTOS_DIR = settings.documents_path

MAX_USER_PHOTO_BYTES = 6 * 1024 * 1024
USER_PHOTO_PREFIX = "USR_"
DATA_URL_PATTERN = re.compile(
    r"^data:image/(?P<subtype>png|jpeg|jpg|webp);base64,(?P<payload>[A-Za-z0-9+/=\r\n]+)$"
)
PHOTO_SUFFIXES = {
    "png": ".png",
    "jpeg": ".jpg",
    "jpg": ".jpg",
    "webp": ".webp",
}
PHOTO_CONTENT_TYPES = {
    "png": "image/png",
    "jpeg": "image/jpeg",
    "jpg": "image/jpeg",
    "webp": "image/webp",
}


def _decode_user_photo(value: str) -> tuple[bytes, str, str]:
    match = DATA_URL_PATTERN.match(value.strip())
    if match is None:
        raise HTTPException(
            status_code=422,
            detail="La fotografía de la persona debe ser una imagen PNG, JPG o WEBP válida",
        )
    subtype = match.group("subtype").lower()
    try:
        content = base64.b64decode(match.group("payload"), validate=True)
    except (ValueError, binascii.Error) as exc:
        raise HTTPException(
            status_code=422,
            detail="La fotografía de la persona no contiene datos válidos",
        ) from exc
    if not content:
        raise HTTPException(status_code=422, detail="La fotografía de la persona está vacía")
    if len(content) > MAX_USER_PHOTO_BYTES:
        raise HTTPException(
            status_code=413,
            detail="La fotografía de la persona supera el límite de 6 MB",
        )
    return content, PHOTO_SUFFIXES[subtype], PHOTO_CONTENT_TYPES[subtype]


def store_user_photo(user_id: UUID, email: str, data_url: str) -> str:
    content, suffix, _ = _decode_user_photo(data_url)
    USER_PHOTOS_DIR.mkdir(parents=True, exist_ok=True)
    # Convención: USR_<id usuario>_<correo sin @ ni puntos>.<ext>
    # Se limita la parte del correo para no exceder el largo de nombre de archivo.
    safe_email = re.sub(r"[^a-z0-9]", "", email.lower())[:120]
    filename = f"{USER_PHOTO_PREFIX}{user_id}_{safe_email}{suffix}"
    absolute_path = USER_PHOTOS_DIR / filename
    try:
        absolute_path.write_bytes(content)
    except OSError as exc:
        raise HTTPException(
            status_code=500,
            detail="No fue posible guardar la fotografía de la persona",
        ) from exc
    cleanup_user_photos(user_id, keep_name=absolute_path.name)
    return stored_path_for(absolute_path)


def cleanup_user_photos(user_id: UUID, keep_name: str | None = None) -> None:
    """Elimina fotos anteriores del usuario; solo se conserva la indicada."""
    pattern = f"{USER_PHOTO_PREFIX}{user_id}*"
    for directory in {USER_PHOTOS_DIR, LEGACY_USER_PHOTOS_DIR}:
        if not directory.exists():
            continue
        for candidate in directory.glob(pattern):
            if keep_name and candidate.parent == USER_PHOTOS_DIR and candidate.name == keep_name:
                continue
            try:
                candidate.unlink(missing_ok=True)
            except OSError:
                pass


def remove_user_photo(photo_path: str | None) -> None:
    path = _resolve_user_photo(photo_path)
    if path is None:
        return
    try:
        path.unlink(missing_ok=True)
    except OSError:
        pass


def user_photo_file(photo_path: str | None) -> tuple[Path, str] | None:
    path = _resolve_user_photo(photo_path)
    if path is None or not path.is_file():
        return None
    content_type = PHOTO_CONTENT_TYPES.get(path.suffix.lower().lstrip("."), "application/octet-stream")
    return path, content_type


def _resolve_user_photo(photo_path: str | None) -> Path | None:
    if not photo_path:
        return None
    allowed_roots = {USER_PHOTOS_DIR.resolve(), LEGACY_USER_PHOTOS_DIR.resolve()}
    path = resolve_stored_path(photo_path).resolve()
    if path.parent not in allowed_roots or not path.name.startswith(USER_PHOTO_PREFIX):
        return None
    return path
