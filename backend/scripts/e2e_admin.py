"""Crea o elimina el administrador usado por las pruebas E2E.

Uso desde ``backend``:

    python scripts/e2e_admin.py seed
    python scripts/e2e_admin.py delete
"""
from __future__ import annotations

import base64
import secrets
import sys
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from sqlalchemy import func, select

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.auth.models import AppUser  # noqa: E402
from app.auth.security import hash_password  # noqa: E402
from app.core.config import settings  # noqa: E402
from app.db.session import SessionLocal  # noqa: E402
from app.locations.models import City  # noqa: E402

EMAIL = "e2e-admin@example.com"
PASSWORD = "Admin1!Segura"


def seed() -> int:
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        user = db.scalar(
            select(AppUser).where(func.lower(AppUser.email) == EMAIL)
        )
        city = db.get(City, "BOG")
        if city is None or city.country is None:
            raise RuntimeError("No existe la ciudad BOG; aplica migraciones y seed")
        if user is None:
            user = AppUser(
                id=uuid4(),
                email=EMAIL,
                name="Administrador E2E",
                password_hash=hash_password(PASSWORD),
                role="admin",
                company="E2E",
                phone="",
                photo_path="",
                address="E2E",
                city=city.name,
                country=city.country.name,
                city_id=city.code,
                usage_type="personal",
                account_type_id=1,
                bc_node_id=str(uuid4()),
                public_key_b64=base64.b64encode(secrets.token_bytes(32)).decode("ascii"),
                rating_avg=0,
                rating_count=0,
                is_active=True,
                is_staff=True,
                is_superuser=True,
                is_verified=True,
                token_version=0,
                created_at=now,
                updated_at=now,
                last_login=None,
            )
            db.add(user)
        else:
            user.password_hash = hash_password(PASSWORD)
            user.role = "admin"
            user.is_active = True
            user.token_version = 0
            user.updated_at = now
        db.commit()
    print("E2E_ADMIN_READY", EMAIL)
    return 0


def delete() -> int:
    with SessionLocal() as db:
        user = db.scalar(
            select(AppUser).where(func.lower(AppUser.email) == EMAIL)
        )
        if user is not None:
            db.delete(user)
            db.commit()
            print("E2E_ADMIN_DELETED", EMAIL)
        else:
            print("E2E_ADMIN_NOT_FOUND", EMAIL)
    return 0


def main() -> int:
    if settings.env != "development":
        print(
            "e2e_admin.py solo puede ejecutarse con ENV=development",
            file=sys.stderr,
        )
        return 3
    action = sys.argv[1] if len(sys.argv) > 1 else "seed"
    if action == "seed":
        return seed()
    if action == "delete":
        return delete()
    print("Acción inválida: usa seed o delete", file=sys.stderr)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
