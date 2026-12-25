from __future__ import annotations

import base64
import logging
import re
import secrets
from datetime import datetime, timezone
from uuid import UUID, uuid4

from fastapi import HTTPException, Request
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.admin.schemas import AdminUserCreateCommand, AdminUserRead, AdminUserUpdateCommand
from app.auth.email_verification import send_registration_confirmation_email
from app.auth.models import AccountType, AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import hash_password, normalize_role, revoke_user_sessions, verify_password
from app.commissions.service import ensure_commission_account
from app.core.audit import audit_event, get_client_ip
from app.events.models import StoredEvent
from app.locations.models import City
from app.profiles.models import Profile

logger = logging.getLogger(__name__)


def to_admin_user_read(user: AppUser) -> AdminUserRead:
    return AdminUserRead(
        id=str(user.id),
        name=user.name,
        email=user.email,
        role=normalize_role(user.role),
        company=user.company or "",
        phone=user.phone or "",
        address=user.address or "",
        city=user.city or "",
        country=user.country or "",
        city_id=user.city_id or "",
        usage_type=user.usage_type or "personal",
        islocal=bool(getattr(user, "islocal", False)),
        account_type=user.account_type_record.name if user.account_type_record else "Freemium",
        account_type_id=user.account_type_id or 1,
        rating_avg=float(user.rating_avg or 0),
        rating_count=int(user.rating_count or 0),
        is_active=bool(user.is_active),
        bids_blocked=bool(getattr(user, "bids_blocked", False)),
        bids_blocked_at=getattr(user, "bids_blocked_at", None),
        bids_blocked_reason=(getattr(user, "bids_blocked_reason", "") or None),
        created_at=user.created_at,
        updated_at=user.updated_at,
        last_login=user.last_login,
    )


def _normalize_phone(value: str) -> str:
    return re.sub(r"\D", "", value or "")


def _get_user(db: Session, user_id: str) -> AppUser:
    try:
        identifier = UUID(user_id)
    except (ValueError, AttributeError) as exc:
        raise HTTPException(status_code=404, detail="Usuario no encontrado") from exc
    user = db.get(AppUser, identifier)
    if user is None:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    return user


def _get_profile(db: Session, role: str) -> Profile:
    profile = db.get(Profile, role)
    if profile is None or not profile.is_active:
        raise HTTPException(status_code=422, detail="El rol seleccionado no está disponible")
    return profile


def _get_city(db: Session, city_id: str) -> City:
    city = db.get(City, city_id.strip().upper())
    if city is None or not city.is_active or city.country is None or not city.country.is_active:
        raise HTTPException(status_code=422, detail="La ciudad seleccionada no está disponible")
    return city


def _get_account_type(db: Session, account_type: str) -> AccountType:
    identifier = 2 if account_type == "premium" else 1
    record = db.get(AccountType, identifier)
    if record is None:
        raise HTTPException(status_code=422, detail="El tipo de cuenta seleccionado no está disponible")
    return record


def _phone_in_use(
    db: Session,
    phone: str,
    email: str,
    *,
    exclude_user_id: UUID | None = None,
) -> bool:
    normalized = _normalize_phone(phone)
    if not normalized:
        return False
    users = db.scalars(select(AppUser).where(AppUser.phone != "")).all()
    return any(
        _normalize_phone(user.phone) == normalized
        and (user.email or "").strip().lower() != email
        and (exclude_user_id is None or user.id != exclude_user_id)
        for user in users
    )


def _active_admin_count(db: Session) -> int:
    return int(
        db.scalar(
            select(func.count())
            .select_from(AppUser)
            .where(
                AppUser.role.in_(("admin", "administrador")),
                AppUser.is_active.is_(True),
            )
        )
        or 0
    )


def _assert_admin_continuity(
    db: Session,
    target: AppUser,
    *,
    new_role: str,
    new_active: bool,
    admin_id: str,
) -> None:
    target_is_admin = normalize_role(target.role) == "administrador"
    if str(target.id) == admin_id:
        if not new_active:
            raise HTTPException(status_code=409, detail="No puedes desactivar tu propia cuenta")
        if normalize_role(new_role) != "administrador":
            raise HTTPException(status_code=409, detail="No puedes cambiar tu propio rol de administrador")
    if target_is_admin and target.is_active and (
        normalize_role(new_role) != "administrador" or not new_active
    ):
        if _active_admin_count(db) <= 1:
            raise HTTPException(
                status_code=409,
                detail="No puedes dejar el sistema sin al menos un administrador activo",
            )


def _validate_usage(usage_type: str, company: str, phone: str) -> None:
    if usage_type == "empresarial":
        if not company.strip():
            raise HTTPException(status_code=422, detail="La empresa es obligatoria para el uso empresarial")
        if not phone.strip():
            raise HTTPException(status_code=422, detail="El teléfono es obligatorio para el uso empresarial")


def _assert_email_role_available(
    db: Session,
    *,
    email: str,
    database_role: str,
    exclude_user_id: UUID | None = None,
) -> None:
    statement = select(AppUser).where(
        func.lower(AppUser.email) == email,
        AppUser.role == database_role,
    )
    if exclude_user_id is not None:
        statement = statement.where(AppUser.id != exclude_user_id)
    if db.scalar(statement.limit(1)) is not None:
        raise HTTPException(
            status_code=409,
            detail="Ya existe un usuario con ese correo y ese rol",
        )


def create_admin_user(
    command: AdminUserCreateCommand,
    *,
    db: Session,
    admin: AuthenticatedUser,
    request: Request,
) -> AdminUserRead:
    email = command.email.strip().lower()
    full_name = command.name.strip()
    profile = _get_profile(db, command.role)
    _assert_email_role_available(
        db,
        email=email,
        database_role=profile.database_role,
    )
    if _phone_in_use(db, command.phone, email):
        raise HTTPException(status_code=409, detail="Este número de teléfono ya existe para otro usuario")

    city = _get_city(db, command.city_id)
    account_type = _get_account_type(db, command.account_type)
    company = command.company.strip() or full_name
    phone = command.phone.strip()
    _validate_usage(command.usage_type, company, phone)

    existing_users = db.scalars(
        select(AppUser).where(func.lower(AppUser.email) == email)
    ).all()
    matching_password = next(
        (user for user in existing_users if verify_password(command.password, user.password_hash)),
        None,
    )
    if existing_users and matching_password is None:
        raise HTTPException(
            status_code=409,
            detail="Ya existe una cuenta con ese correo. Usa la misma contraseña para agregar otro perfil",
        )

    now = datetime.now(timezone.utc)
    user = AppUser(
        id=uuid4(),
        email=email,
        name=full_name,
        password_hash=(
            matching_password.password_hash
            if matching_password is not None
            else hash_password(command.password)
        ),
        role=profile.database_role,
        company=company,
        phone=phone,
        address=command.address.strip(),
        city=city.name,
        country=city.country.name,
        city_id=city.code,
        usage_type=command.usage_type,
        account_type_id=account_type.id,
        account_type_record=account_type,
        city_record=city,
        bc_node_id=str(uuid4()),
        public_key_b64=base64.b64encode(secrets.token_bytes(32)).decode("ascii"),
        rating_avg=0,
        rating_count=0,
        is_active=command.is_active,
        is_staff=False,
        is_superuser=False,
        is_verified=False,
        token_version=0,
        created_at=now,
        updated_at=now,
        last_login=None,
    )
    try:
        db.add(user)
        ensure_commission_account(db, user.id)
        db.add(
            StoredEvent(
                aggregate_type="user",
                aggregate_id=str(user.id),
                event_type="UserRegistered",
                version=1,
                actor_id=admin.id,
                payload={
                    "role": command.role,
                    "usage_type": command.usage_type,
                    "account_type": command.account_type,
                    "city_id": city.code,
                    "country_code": city.country_code,
                },
                metadata_json={
                    "source": "admin_panel",
                    "created_by": admin.id,
                },
            )
        )
        db.commit()
        db.refresh(user)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="No se pudo crear el usuario con esos datos") from exc

    try:
        send_registration_confirmation_email(user)
    except Exception:
        logger.exception(
            "No fue posible enviar el correo de confirmación a %s",
            user.email,
        )

    audit_event(
        "admin_user_create",
        "success",
        admin_id=admin.id,
        target_user_id=str(user.id),
        role=normalize_role(user.role),
        active=bool(user.is_active),
        ip=get_client_ip(request),
    )
    return to_admin_user_read(user)


def update_admin_user(
    user_id: str,
    command: AdminUserUpdateCommand,
    *,
    db: Session,
    admin: AuthenticatedUser,
    request: Request,
) -> AdminUserRead:
    user = _get_user(db, user_id)
    new_role = user.role
    if command.role is not None:
        new_role = _get_profile(db, command.role).database_role
    new_active = user.is_active if command.is_active is None else command.is_active
    _assert_admin_continuity(
        db,
        user,
        new_role=new_role,
        new_active=new_active,
        admin_id=admin.id,
    )

    new_email = (command.email if command.email is not None else user.email).strip().lower()
    if new_email != user.email:
        other_with_email = db.scalar(
            select(AppUser)
            .where(func.lower(AppUser.email) == new_email, AppUser.id != user.id)
            .limit(1)
        )
        if other_with_email is not None:
            raise HTTPException(
                status_code=409,
                detail="Ese correo ya está asociado a otra cuenta; edita la cuenta existente o usa otro correo",
            )
        _assert_email_role_available(
            db,
            email=new_email,
            database_role=new_role,
            exclude_user_id=user.id,
        )
    elif command.role is not None and new_role != user.role:
        _assert_email_role_available(
            db,
            email=new_email,
            database_role=new_role,
            exclude_user_id=user.id,
        )

    new_phone = command.phone if command.phone is not None else user.phone
    if _phone_in_use(db, new_phone, new_email, exclude_user_id=user.id):
        raise HTTPException(status_code=409, detail="Este número de teléfono ya existe para otro usuario")

    role_changed = command.role is not None and new_role != user.role
    active_changed = command.is_active is not None and new_active != user.is_active
    now = datetime.now(timezone.utc)
    if command.bids_blocked is not None and normalize_role(new_role) != "transportista":
        raise HTTPException(
            status_code=422,
            detail="Solo se puede bloquear o desbloquear la creación de pujas a transportadores",
        )

    new_company = command.company if command.company is not None else user.company
    new_usage = command.usage_type if command.usage_type is not None else user.usage_type
    _validate_usage(new_usage, new_company, new_phone)

    if command.city_id is not None:
        city = _get_city(db, command.city_id)
        user.city_record = city
        user.city_id = city.code
        user.city = city.name
        user.country = city.country.name
    if command.account_type is not None:
        account_type = _get_account_type(db, command.account_type)
        user.account_type_record = account_type
        user.account_type_id = account_type.id
    if command.name is not None:
        user.name = command.name
    if command.email is not None:
        user.email = new_email
    if command.role is not None:
        user.role = new_role
    if command.company is not None:
        user.company = new_company
    if command.phone is not None:
        user.phone = new_phone
    if command.address is not None:
        user.address = command.address
    if command.usage_type is not None:
        user.usage_type = new_usage
    if command.is_active is not None:
        user.is_active = new_active
    if command.bids_blocked is not None:
        if command.bids_blocked:
            user.bids_blocked = True
            if not user.bids_blocked_at:
                user.bids_blocked_at = now
            if not (user.bids_blocked_reason or "").strip():
                user.bids_blocked_reason = "Bloqueo manual por administrador"
        else:
            user.bids_blocked = False
            user.bids_blocked_at = None
            user.bids_blocked_reason = ""
    elif role_changed and normalize_role(new_role) != "transportista":
        user.bids_blocked = False
        user.bids_blocked_at = None
        user.bids_blocked_reason = ""

    if role_changed or active_changed:
        revoke_user_sessions(user)
    user.updated_at = now

    try:
        db.commit()
        db.refresh(user)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="No se pudo actualizar el usuario con esos datos") from exc

    audit_event(
        "admin_user_update",
        "success",
        admin_id=admin.id,
        target_user_id=str(user.id),
        role=normalize_role(user.role),
        active=bool(user.is_active),
        bids_blocked=bool(user.bids_blocked),
        ip=get_client_ip(request),
    )
    return to_admin_user_read(user)


def unblock_carrier_bids(
    user_id: str,
    *,
    db: Session,
    admin: AuthenticatedUser,
    request: Request,
) -> AdminUserRead:
    """Desbloquea a un transportador para que pueda volver a pujar por envíos."""
    user = _get_user(db, user_id)
    if normalize_role(user.role) != "transportista":
        raise HTTPException(
            status_code=422,
            detail="Solo se pueden desbloquear transportadores",
        )
    changed = bool(user.bids_blocked)
    if changed:
        user.bids_blocked = False
        user.bids_blocked_at = None
        user.bids_blocked_reason = ""
        user.updated_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(user)
    audit_event(
        "admin_carrier_unblock_bids",
        "success",
        admin_id=admin.id,
        target_user_id=str(user.id),
        role=normalize_role(user.role),
        changed=changed,
        ip=get_client_ip(request),
    )
    return to_admin_user_read(user)


def deactivate_admin_user(
    user_id: str,
    *,
    db: Session,
    admin: AuthenticatedUser,
    request: Request,
) -> None:
    user = _get_user(db, user_id)
    _assert_admin_continuity(
        db,
        user,
        new_role=user.role,
        new_active=False,
        admin_id=admin.id,
    )
    if not user.is_active:
        return
    user.is_active = False
    revoke_user_sessions(user)
    user.updated_at = datetime.now(timezone.utc)
    db.commit()
    audit_event(
        "admin_user_deactivate",
        "success",
        admin_id=admin.id,
        target_user_id=str(user.id),
        role=normalize_role(user.role),
        ip=get_client_ip(request),
    )
