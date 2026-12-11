"""Resolución de rutas para archivos persistidos en disco."""
from pathlib import Path

from app.core.config import settings


def resolve_stored_path(stored_path: str) -> Path:
    """Acepta rutas nuevas absolutas y rutas históricas relativas al proyecto."""
    path = Path(stored_path)
    if path.is_absolute():
        return path
    return (settings.storage_root_path / path).resolve()


def stored_path_for(absolute_path: Path) -> str:
    """Guarda una ruta relativa si está dentro del storage root; si no, absoluta."""
    resolved = absolute_path.resolve()
    try:
        return str(resolved.relative_to(settings.storage_root_path)).replace("\\", "/")
    except ValueError:
        return str(resolved)
