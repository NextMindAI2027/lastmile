import base64
import logging
import secrets
from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.models import AppUser
from app.auth.security import hash_password
from app.commissions.service import ensure_commission_account
from app.core.config import settings
from app.locations.models import City

logger = logging.getLogger(__name__)


def ensure_admin_user(db: Session) -> AppUser | None:
    """Create the configured administrator if it does not exist.

    The lookup is scoped to ``ADMIN_EMAIL`` on purpose: a legacy or test
    administrator with another address must not prevent the operator from
    creating the intended account. Existing users are never promoted
    silently.
    """
    admin_email = settings.admin_email.strip().lower()
    admin_password = settings.admin_password
    if not admin_email or not admin_password:
        logger.warning(
            "No se configuraron ADMIN_EMAIL/ADMIN_PASSWORD; se omite la creación automática "
            "del administrador."
        )
        return None

    existing = db.scalar(
        select(AppUser).where(
            func.lower(AppUser.email) == admin_email,
            AppUser.role.in_(("admin", "administrador")),
        )
    )
    if existing is not None:
        if not getattr(existing, "is_active", True):
            logger.warning(
                "El administrador configurado %s existe pero está inactivo; "
                "no se crea una cuenta duplicada.",
                admin_email,
            )
        return existing

    conflicting = db.scalar(
        select(AppUser).where(func.lower(AppUser.email) == admin_email)
    )
    if conflicting is not None:
        logger.warning(
            "El correo %s ya existe con rol %s; no se promueve automáticamente. "
            "Revisa la cuenta o usa otro ADMIN_EMAIL.",
            admin_email,
            getattr(conflicting, "role", "desconocido"),
        )
        return None

    city = db.get(City, "BOG")
    if city is None or city.country is None:
        raise RuntimeError("No existe la ciudad BOG necesaria para crear el administrador")

    now = datetime.now(timezone.utc)
    user = AppUser(
        id=uuid4(),
        email=admin_email,
        name="Administrador",
        password_hash=hash_password(admin_password),
        role="admin",
        company="Ultima Milla",
        phone="",
        photo_path="",
        address="Administracion",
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
    ensure_commission_account(db, user.id)
    db.commit()
    db.refresh(user)
    logger.info("Administrador inicial creado desde configuración: %s", admin_email)
    return user
