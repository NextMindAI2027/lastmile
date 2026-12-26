import base64
import logging
import re
import secrets
from datetime import datetime, timezone
from urllib.parse import urlencode
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from fastapi.responses import FileResponse, RedirectResponse
from sqlalchemy import func, inspect, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.email_verification import (
    send_password_reset_email,
    send_registration_confirmation_email,
)
from app.auth.models import AppUser, UserRegistrationLocation
from app.commissions.service import ensure_commission_account
from app.auth.photos import remove_user_photo, store_user_photo, user_photo_file
from app.auth.schemas import (
    AuthenticatedUser,
    ChangePasswordCommand,
    ForgotPasswordCommand,
    LoginCommand,
    LoginResult,
    ProfileOption,
    RegisterCommand,
    RegistrationPolicyOut,
    ResetPasswordCommand,
    SelectProfileCommand,
    UserProfileOut,
    UserProfileUpdateCommand,
)
from app.auth.security import (
    EMAIL_NOT_VERIFIED_MESSAGE,
    PROFILE_ROLES as ADMIN_PROFILE_ROLES,
    PROFILE_SELECTION_TTL_SECONDS,
    TOKEN_TTL_SECONDS,
    create_access_token,
    create_password_reset_token,
    create_profile_selection_token,
    decode_email_verification_token,
    decode_password_reset_token,
    decode_profile_selection_token,
    decode_registration_cancellation_token,
    get_current_user,
    hash_password,
    normalize_role,
    password_reset_fingerprint,
    revoke_user_sessions,
    verify_password,
)
from app.core.address_validation import parse_address_location
from app.core.config import settings
from app.db.session import get_db
from app.events.models import StoredEvent
from app.geo import service as geo_service
from app.locations.models import City
from app.profiles.models import Profile
from app.referrals.models import UserReferral
from app.shipments.models import ShipmentRecord
from app.shipments.overdue_incidents import generate_overdue_transit_incidents
from app.shipments.queries import list_carrier_vehicles
from app.vehicles.models import CarrierVehicle
from app.vehicles.schemas import CarrierVehicleCommand, CarrierVehicleOut

router = APIRouter(prefix="/auth", tags=["autenticación"])
logger = logging.getLogger(__name__)
EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
PHONE_ALREADY_EXISTS = "Este número de teléfono ya existe, para otro usuario, utiliza un número distinto."
GUEST_INVITATION_REQUIRED_MESSAGE = (
    "El registro está disponible solo mediante una invitación válida."
)
REGISTRATION_OUTSIDE_ZONE_MESSAGE = (
    "La dirección suministrada no esta dentro de una zona local identificada "
    "(Círculo de Confianza), Envío Fácil no opera para direcciones que no esten "
    "dentro de las zonas locales identificadas. ¿Desea resgistrarse de todos modos?"
)


def registration_address_has_zone(db: Session, address: str) -> bool:
    parsed = parse_address_location(address)
    if parsed is None:
        return False
    city, department = parsed
    if not city or not department:
        return False
    try:
        return bool(
            geo_service.find_geolocation_zones_containing_address(
                db,
                address,
                department,
                city,
            )
        )
    except geo_service.GeoEasyError as exc:
        logger.warning("No fue posible validar la zona de la dirección de registro: %s", exc.detail)
        return False
    except Exception:
        logger.exception("Error inesperado validando la zona de la dirección de registro")
        return False


@router.get("/registration-policy", response_model=RegistrationPolicyOut)
def get_registration_policy() -> RegistrationPolicyOut:
    return RegistrationPolicyOut(is_guest=bool(settings.is_guest))


def _normalize_phone(value: str) -> str:
    return re.sub(r"\D", "", value or "")


def _account_type_fields(user: AppUser) -> dict:
    account_type_id = user.account_type_id or 1
    account_type = user.account_type_record.name if user.account_type_record else "Freemium"
    return {"account_type_id": account_type_id, "account_type": account_type}


def _authenticated_user(user: AppUser, active_role: str | None = None) -> AuthenticatedUser:
    is_admin = normalize_role(user.role) == "administrador"
    return AuthenticatedUser(
        id=str(user.id),
        email=user.email,
        name=user.name,
        role=normalize_role(active_role or user.role),
        is_admin=is_admin,
        usage_type=user.usage_type,
        is_verified=bool(getattr(user, "is_verified", True)),
        islocal=bool(getattr(user, "islocal", False)),
        requires_email_validation=settings.is_doble_opt_in and not is_admin,
        **_account_type_fields(user),
    )


def _session_result(
    user: AppUser,
    active_role: str | None = None,
    *,
    circulo_confianza_message: str | None = None,
) -> LoginResult:
    return LoginResult(
        access_token=create_access_token(user, active_role=active_role),
        expires_in=TOKEN_TTL_SECONDS,
        user=_authenticated_user(user, active_role=active_role),
        circulo_confianza_message=circulo_confianza_message,
    )


def _profile_option(user: AppUser, active_role: str | None = None, profile_id: str | None = None) -> ProfileOption:
    return ProfileOption(
        id=profile_id or str(user.id),
        email=user.email,
        name=user.name,
        role=normalize_role(active_role or user.role),
        usage_type=user.usage_type,
        company=user.company or "",
        **_account_type_fields(user),
    )


def _validate_overdue_deliveries_for_sender(
    db: Session,
    user: AppUser,
    active_role: str | None = None,
) -> int:
    """Ejecuta la validación de entregas excedidas cuando entra un remitente."""
    if normalize_role(active_role or user.role) != "remitente":
        return 0
    try:
        bind = db.get_bind()
        if bind is None or not inspect(bind).has_table("shipments"):
            return 0
        if not inspect(bind).has_table("shipment_incidents"):
            return 0
    except Exception:
        return 0
    try:
        return generate_overdue_transit_incidents(db)
    except Exception:
        logger.exception(
            "No fue posible validar entregas estimadas excedidas al ingresar el remitente"
        )
        db.rollback()
        return 0


def _assign_registration_geolocation_zones(
    db: Session,
    user_id: UUID,
    latitude: float,
    longitude: float,
    assigned_at: datetime,
    *,
    department: str = "",
    city: str = "",
) -> list[UUID]:
    try:
        connection = db.connection()
        inspector = inspect(connection)
        if not inspector.has_table("geolocationzone") or not inspector.has_table(
            "user_geolocation_zones"
        ):
            return []
    except Exception:
        return []
    try:
        with db.begin_nested():
            return geo_service.assign_geolocation_zones_for_user_location(
                db,
                user_id,
                latitude,
                longitude,
                department=department,
                city=city,
                assigned_at=assigned_at,
            )
    except Exception:
        logger.exception(
            "No fue posible asignar las zonas de geolocalización al usuario %s",
            user_id,
        )
        return []


def _admin_virtual_profile_id(user_id: UUID, role: str) -> str:
    return f"admin:{user_id}:{role}"


def _admin_virtual_profiles(user: AppUser) -> list[ProfileOption]:
    return [
        _profile_option(user, active_role=role, profile_id=_admin_virtual_profile_id(user.id, role))
        for role in ADMIN_PROFILE_ROLES
    ]


@router.post("/login", response_model=LoginResult)
def login(command: LoginCommand, db: Session = Depends(get_db)):
    email = command.email.strip().lower()
    users = db.scalars(
        select(AppUser)
        .where(func.lower(AppUser.email) == email, AppUser.is_active.is_(True))
        .order_by(AppUser.created_at)
    ).all()
    matching = [user for user in users if verify_password(command.password, user.password_hash)]
    if not matching:
        raise HTTPException(status_code=401, detail="Correo o contraseña incorrectos")
    if settings.is_doble_opt_in:
        matching = [
            user
            for user in matching
            if normalize_role(user.role) == "administrador" or user.is_verified
        ]
        if not matching:
            raise HTTPException(status_code=403, detail=EMAIL_NOT_VERIFIED_MESSAGE)
    if len(matching) == 1 and normalize_role(matching[0].role) != "administrador":
        _validate_overdue_deliveries_for_sender(db, matching[0])
        return _session_result(matching[0])
    admin_profiles = [
        profile
        for user in matching
        if normalize_role(user.role) == "administrador"
        for profile in _admin_virtual_profiles(user)
    ]
    if admin_profiles:
        return LoginResult(
            expires_in=PROFILE_SELECTION_TTL_SECONDS,
            requires_profile_selection=True,
            selection_token=create_profile_selection_token(email, [profile.id for profile in admin_profiles]),
            profiles=admin_profiles,
        )
    return LoginResult(
        expires_in=PROFILE_SELECTION_TTL_SECONDS,
        requires_profile_selection=True,
        selection_token=create_profile_selection_token(email, [str(user.id) for user in matching]),
        profiles=[_profile_option(user) for user in matching],
    )


@router.post("/select-profile", response_model=LoginResult)
def select_profile(command: SelectProfileCommand, db: Session = Depends(get_db)):
    email, allowed_user_ids = decode_profile_selection_token(command.selection_token)
    if command.profile_id not in allowed_user_ids:
        raise HTTPException(status_code=401, detail="El perfil seleccionado no pertenece a esta sesión")
    active_role = None
    try:
        if command.profile_id.startswith("admin:"):
            raw_user_id, active_role = command.profile_id.removeprefix("admin:").rsplit(":", 1)
            user_id = UUID(raw_user_id)
        else:
            user_id = UUID(command.profile_id)
    except (ValueError, AttributeError) as exc:
        raise HTTPException(status_code=401, detail="Perfil inválido") from exc
    if active_role is not None and active_role not in ADMIN_PROFILE_ROLES:
        raise HTTPException(status_code=401, detail="Perfil inválido")
    user = db.scalar(
        select(AppUser).where(
            AppUser.id == user_id,
            func.lower(AppUser.email) == email,
            AppUser.is_active.is_(True),
        )
    )
    if user is None:
        raise HTTPException(status_code=401, detail="El perfil ya no está disponible")
    if (
        settings.is_doble_opt_in
        and not user.is_verified
        and normalize_role(user.role) != "administrador"
    ):
        raise HTTPException(status_code=403, detail=EMAIL_NOT_VERIFIED_MESSAGE)
    if active_role is not None and normalize_role(user.role) != "administrador":
        raise HTTPException(status_code=401, detail="El perfil administrador ya no está disponible")
    _validate_overdue_deliveries_for_sender(db, user, active_role=active_role)
    return _session_result(user, active_role=active_role)


@router.post("/register", response_model=LoginResult, status_code=201)
def register(command: RegisterCommand, db: Session = Depends(get_db)):
    email = command.email.strip().lower()
    full_name = command.full_name.strip()
    if not EMAIL_PATTERN.fullmatch(email):
        raise HTTPException(status_code=422, detail="Ingresa un correo electrónico válido")
    if len(full_name) < 2:
        raise HTTPException(status_code=422, detail="El nombre debe contener al menos dos caracteres")
    if not command.terms_accepted:
        raise HTTPException(status_code=422, detail="Debes aceptar los términos y condiciones")

    phone = command.phone.strip()
    normalized_phone = _normalize_phone(phone)
    if normalized_phone:
        phone_users = db.scalars(select(AppUser).where(AppUser.phone != "")).all()
        if any(
            _normalize_phone(user.phone) == normalized_phone
            and (user.email or "").strip().lower() != email
            for user in phone_users
        ):
            raise HTTPException(status_code=409, detail=PHONE_ALREADY_EXISTS)

    profile = db.get(Profile, command.role)
    if profile is None or not profile.is_active:
        raise HTTPException(status_code=422, detail="El perfil seleccionado no está disponible")

    city = db.get(City, command.city_id.strip().upper())
    if city is None or not city.is_active or city.country is None or not city.country.is_active:
        raise HTTPException(status_code=422, detail="La ciudad seleccionada no está disponible")

    if command.vehicles:
        plates = [vehicle.plate for vehicle in command.vehicles]
        existing_plate = db.scalar(
            select(CarrierVehicle.plate).where(CarrierVehicle.plate.in_(plates)).limit(1)
        )
        if existing_plate:
            raise HTTPException(
                status_code=409,
                detail=f"Ya existe un vehículo registrado con la placa {existing_plate}",
            )

    existing = db.scalars(
        select(AppUser).where(func.lower(AppUser.email) == email).order_by(AppUser.created_at)
    ).all()
    if any(user.role == profile.database_role for user in existing):
        raise HTTPException(status_code=409, detail="Ya tienes un perfil con ese correo y tipo de usuario")
    matching_password = next(
        (user for user in existing if verify_password(command.password, user.password_hash)),
        None,
    )
    if existing and matching_password is None:
        raise HTTPException(
            status_code=409,
            detail="Ya existe una cuenta con ese correo. Usa la misma contraseña para agregar otro perfil",
        )

    # Referido: solo se persiste si el correo del invitador es válido, existe,
    # está activo y no es el mismo correo que se está registrando.
    referrer: AppUser | None = None
    referral_email = command.referral_email
    if referral_email and referral_email != email and EMAIL_PATTERN.fullmatch(referral_email):
        referrer = db.scalar(
            select(AppUser)
            .where(
                func.lower(AppUser.email) == referral_email,
                AppUser.is_active.is_(True),
            )
            .order_by(AppUser.created_at)
        )

    if settings.is_guest and referrer is None:
        raise HTTPException(status_code=403, detail=GUEST_INVITATION_REQUIRED_MESSAGE)
    if referrer is None and not command.confirm_outside_zone:
        if not registration_address_has_zone(db, command.address.strip()):
            raise HTTPException(status_code=409, detail=REGISTRATION_OUTSIDE_ZONE_MESSAGE)

    now = datetime.now(timezone.utc)
    user_id = uuid4()
    photo_path = store_user_photo(user_id, email, command.photo_data_url) if command.photo_data_url else ""
    user = AppUser(
        id=user_id,
        email=email,
        name=full_name,
        password_hash=matching_password.password_hash if matching_password else hash_password(command.password),
        role=profile.database_role,
        company=command.company.strip(),
        phone=phone,
        photo_path=photo_path,
        address=command.address.strip(),
        city=city.name,
        country=city.country.name,
        city_id=city.code,
        usage_type=command.usage_type,
        account_type_id=2 if command.account_type == "premium" else 1,
        bc_node_id=str(uuid4()),
        # La clave pública es una credencial provisional hasta vincular una wallet.
        public_key_b64=base64.b64encode(secrets.token_bytes(32)).decode("ascii"),
        rating_avg=0,
        rating_count=0,
        is_active=True,
        is_staff=False,
        is_superuser=False,
        is_verified=False,
        islocal=False,
        created_at=now,
        updated_at=now,
        last_login=None,
    )
    circulo_confianza_message: str | None = None
    try:
        db.add(user)
        ensure_commission_account(db, user.id)
        registration_location = command.registration_location
        db.add(UserRegistrationLocation(
            id=uuid4(),
            user_id=user.id,
            latitude=registration_location.latitude,
            longitude=registration_location.longitude,
            accuracy_m=registration_location.accuracy_m,
            captured_at=registration_location.captured_at or now,
            created_at=now,
        ))
        if referrer is not None:
            db.add(UserReferral(referrer_id=referrer.id, referred_id=user.id))
        for vehicle in command.vehicles:
            db.add(CarrierVehicle(
                id=uuid4(),
                carrier_id=user.id,
                vehicle_type=vehicle.vehicle_type,
                plate=vehicle.plate,
                capacity_kg=vehicle.capacity_kg,
                model=vehicle.model,
                driver_name=vehicle.driver.name if vehicle.driver else None,
                driver_document=vehicle.driver.document if vehicle.driver else None,
                driver_phone=vehicle.driver.phone if vehicle.driver else None,
                driver_license=vehicle.driver.license if vehicle.driver else None,
                helper_name=vehicle.helper.name if vehicle.helper else None,
                helper_document=vehicle.helper.document if vehicle.helper else None,
                helper_phone=vehicle.helper.phone if vehicle.helper else None,
                helper_license=vehicle.helper.license if vehicle.helper else None,
                created_at=now,
                updated_at=now,
            ))
        db.add(StoredEvent(
            aggregate_type="user",
            aggregate_id=str(user.id),
            event_type="UserRegistered",
            version=1,
            actor_id=str(user.id),
            payload={
                "role": command.role,
                "usage_type": command.usage_type,
                "account_type": command.account_type,
                "city_id": city.code,
                "country_code": city.country_code,
                "vehicles_count": len(command.vehicles),
                "has_photo": bool(photo_path),
                "referred_by": str(referrer.id) if referrer is not None else None,
                "outside_zone_confirmed": bool(command.confirm_outside_zone),
            },
            metadata_json={"source": "self_registration"},
        ))
        db.flush()
        parsed_location = parse_address_location(command.address)
        location_city, location_department = parsed_location or ("", "")
        assigned_zone_ids = _assign_registration_geolocation_zones(
            db,
            user.id,
            registration_location.latitude,
            registration_location.longitude,
            now,
            department=location_department,
            city=location_city,
        )
        is_local = bool(assigned_zone_ids)
        user.islocal = is_local
        circulo_confianza_message = (
            geo_service.TRUST_CIRCLE_INSIDE_MESSAGE
            if is_local
            else geo_service.TRUST_CIRCLE_OUTSIDE_MESSAGE
        )
        db.commit()
        db.refresh(user)
    except IntegrityError as exc:
        db.rollback()
        remove_user_photo(photo_path)
        raise HTTPException(status_code=409, detail="No se pudo crear la cuenta con esos datos") from exc
    except Exception:
        db.rollback()
        remove_user_photo(photo_path)
        raise

    try:
        send_registration_confirmation_email(user)
    except Exception:
        logger.exception("No fue posible enviar el correo de confirmación a %s", user.email)

    return _session_result(user, circulo_confianza_message=circulo_confianza_message)


@router.post("/forgot-password")
def forgot_password(command: ForgotPasswordCommand, db: Session = Depends(get_db)):
    email = command.email.strip().lower()
    if not EMAIL_PATTERN.fullmatch(email):
        raise HTTPException(status_code=422, detail="Ingresa un correo electrónico válido")
    users = db.scalars(
        select(AppUser)
        .where(func.lower(AppUser.email) == email, AppUser.is_active.is_(True))
        .order_by(AppUser.created_at)
    ).all()
    if users:
        fingerprint = password_reset_fingerprint(user.password_hash for user in users)
        token = create_password_reset_token(email, fingerprint)
        try:
            send_password_reset_email(users[0], token)
        except Exception:
            logger.exception("No fue posible enviar el correo de recuperación a %s", email)
    return {
        "message": (
            "Si el correo está registrado, recibirás un enlace para restablecer tu contraseña."
        )
    }


@router.get("/reset-password/validate")
def validate_reset_password_token(
    token: str = Query(default=""),
    db: Session = Depends(get_db),
):
    if not token:
        return {"valid": False}
    try:
        email, fingerprint = decode_password_reset_token(token)
    except HTTPException:
        return {"valid": False}
    users = db.scalars(
        select(AppUser).where(
            func.lower(AppUser.email) == email,
            AppUser.is_active.is_(True),
        )
    ).all()
    if not users:
        return {"valid": False}
    current_fingerprint = password_reset_fingerprint(user.password_hash for user in users)
    return {"valid": current_fingerprint == fingerprint}


@router.post("/reset-password", status_code=204)
def reset_password(command: ResetPasswordCommand, db: Session = Depends(get_db)):
    try:
        email, fingerprint = decode_password_reset_token(command.token)
    except HTTPException as exc:
        raise HTTPException(
            status_code=400,
            detail="El enlace de restablecimiento no es válido o venció",
        ) from exc
    users = db.scalars(
        select(AppUser).where(
            func.lower(AppUser.email) == email,
            AppUser.is_active.is_(True),
        )
    ).all()
    if not users:
        raise HTTPException(
            status_code=400,
            detail="El enlace de restablecimiento no es válido o venció",
        )
    current_fingerprint = password_reset_fingerprint(user.password_hash for user in users)
    if current_fingerprint != fingerprint:
        raise HTTPException(
            status_code=400,
            detail="El enlace de restablecimiento no es válido o ya fue utilizado",
        )
    new_hash = hash_password(command.new_password)
    now = datetime.now(timezone.utc)
    for user in users:
        user.password_hash = new_hash
        revoke_user_sessions(user)
        user.updated_at = now
    db.commit()
    return Response(status_code=204)


@router.get("/me", response_model=AuthenticatedUser)
def me(user: AuthenticatedUser = Depends(get_current_user)):
    return user


@router.post("/change-password", status_code=204)
def change_password(
    command: ChangePasswordCommand,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    record = db.get(AppUser, UUID(user.id))
    if record is None or not record.is_active:
        raise HTTPException(status_code=401, detail="Usuario inactivo o inexistente")
    if not verify_password(command.current_password, record.password_hash):
        raise HTTPException(status_code=400, detail="La contraseña actual es incorrecta")
    if verify_password(command.new_password, record.password_hash):
        raise HTTPException(
            status_code=400,
            detail="La nueva contraseña debe ser diferente a la actual",
        )

    record.password_hash = hash_password(command.new_password)
    revoke_user_sessions(record)
    record.updated_at = datetime.now(timezone.utc)
    db.commit()
    return Response(status_code=204)


@router.post("/logout", status_code=204)
def logout(
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Cierra la sesión del usuario e invalida todos sus tokens emitidos."""
    record = db.get(AppUser, UUID(user.id))
    if record is None or not record.is_active:
        raise HTTPException(status_code=401, detail="Usuario inactivo o inexistente")
    revoke_user_sessions(record)
    record.updated_at = datetime.now(timezone.utc)
    db.commit()
    return Response(status_code=204)


def _login_redirect(**params: str) -> RedirectResponse:
    query = urlencode(params)
    url = f"{settings.frontend_base_url}/login"
    if query:
        url = f"{url}?{query}"
    return RedirectResponse(url=url, status_code=303)


@router.get("/confirm-email", include_in_schema=False)
def confirm_email(token: str = Query(default=""), db: Session = Depends(get_db)):
    if not token:
        return _login_redirect(confirmacion="invalido")
    try:
        user_id, email = decode_email_verification_token(token)
    except HTTPException:
        return _login_redirect(confirmacion="invalido")
    try:
        user = db.get(AppUser, UUID(user_id))
    except ValueError:
        return _login_redirect(confirmacion="invalido")
    if user is None or not user.is_active or user.email.strip().lower() != email:
        return _login_redirect(confirmacion="invalido")
    if not user.is_verified:
        user.is_verified = True
        user.updated_at = datetime.now(timezone.utc)
        db.commit()
    return _login_redirect(confirmacion="ok")


@router.get("/cancel-registration", include_in_schema=False)
def cancel_registration(token: str = Query(default=""), db: Session = Depends(get_db)):
    if not token:
        return _login_redirect(registro="invalido")
    try:
        user_id, email = decode_registration_cancellation_token(token)
    except HTTPException:
        return _login_redirect(registro="invalido")
    try:
        user = db.get(AppUser, UUID(user_id))
    except ValueError:
        return _login_redirect(registro="invalido")
    if user is None or not user.is_active or user.email.strip().lower() != email:
        return _login_redirect(registro="invalido")
    if user.is_verified:
        return _login_redirect(registro="ya_confirmado")
    user.is_active = False
    revoke_user_sessions(user)
    user.updated_at = datetime.now(timezone.utc)
    db.commit()
    return _login_redirect(registro="cancelado")


def _profile_response(db: Session, record: AppUser, active_role: str | None = None) -> UserProfileOut:
    shipments_count = db.scalar(
        select(func.count())
        .select_from(ShipmentRecord)
        .where(
            or_(
                ShipmentRecord.remitente_id == record.id,
                ShipmentRecord.destinatario_id == record.id,
                ShipmentRecord.transportador_id == record.id,
            )
        )
    )
    city = record.city_record
    return UserProfileOut(
        id=str(record.id),
        email=record.email,
        name=record.name,
        phone=record.phone or "",
        company=record.company or "",
        address=record.address or "",
        city=city.name if city else record.city or "",
        country=city.country.name if city and city.country else record.country or "",
        city_id=record.city_id or (city.code if city else "BOG"),
        usage_type=record.usage_type,
        islocal=bool(getattr(record, "islocal", False)),
        **_account_type_fields(record),
        role=normalize_role(active_role or record.role),
        rating_avg=float(record.rating_avg or 0),
        rating_count=int(record.rating_count or 0),
        photo_url=(
            f"{settings.api_v1_prefix}/auth/profile/photo?v={int(record.updated_at.timestamp())}"
            if record.photo_path and record.updated_at
            else (f"{settings.api_v1_prefix}/auth/profile/photo" if record.photo_path else None)
        ),
        created_at=record.created_at,
        shipments_count=int(shipments_count or 0),
    )


@router.get("/profile", response_model=UserProfileOut)
def get_profile(user: AuthenticatedUser = Depends(get_current_user), db: Session = Depends(get_db)):
    record = db.get(AppUser, UUID(user.id))
    if record is None or not record.is_active:
        raise HTTPException(status_code=401, detail="Usuario inactivo o inexistente")
    return _profile_response(db, record, active_role=user.role)


def _carrier_id_for(user: AuthenticatedUser) -> UUID:
    if user.role != "transportista":
        raise HTTPException(
            status_code=403,
            detail="Solo el perfil transportador puede gestionar sus vehículos",
        )
    try:
        return UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc


def _vehicle_response(
    db: Session,
    carrier_id: UUID,
    vehicle_id: UUID,
) -> CarrierVehicleOut:
    for vehicle in list_carrier_vehicles(db, carrier_id):
        if vehicle.id == vehicle_id:
            return vehicle
    raise HTTPException(status_code=404, detail="El vehículo no existe")


def _apply_vehicle_command(vehicle: CarrierVehicle, command: CarrierVehicleCommand) -> None:
    vehicle.vehicle_type = command.vehicle_type
    vehicle.plate = command.plate
    vehicle.capacity_kg = command.capacity_kg
    vehicle.model = command.model
    vehicle.driver_name = command.driver.name if command.driver else None
    vehicle.driver_document = command.driver.document if command.driver else None
    vehicle.driver_phone = command.driver.phone if command.driver else None
    vehicle.driver_license = command.driver.license if command.driver else None
    vehicle.helper_name = command.helper.name if command.helper else None
    vehicle.helper_document = command.helper.document if command.helper else None
    vehicle.helper_phone = command.helper.phone if command.helper else None
    vehicle.helper_license = command.helper.license if command.helper else None


def _ensure_plate_available(
    db: Session,
    plate: str,
    exclude_vehicle_id: UUID | None = None,
) -> None:
    statement = select(CarrierVehicle.id).where(CarrierVehicle.plate == plate)
    if exclude_vehicle_id is not None:
        statement = statement.where(CarrierVehicle.id != exclude_vehicle_id)
    if db.scalar(statement.limit(1)) is not None:
        raise HTTPException(
            status_code=409,
            detail=f"Ya existe un vehículo registrado con la placa {plate}",
        )


@router.get("/profile/vehicles", response_model=list[CarrierVehicleOut])
def get_profile_vehicles(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Vehículos registrados por el transportador autenticado."""
    carrier_id = _carrier_id_for(user)
    return list_carrier_vehicles(db, carrier_id)


@router.post("/profile/vehicles", response_model=CarrierVehicleOut, status_code=201)
def create_profile_vehicle(
    command: CarrierVehicleCommand,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Registra un vehículo para el transportador autenticado."""
    carrier_id = _carrier_id_for(user)
    _ensure_plate_available(db, command.plate)
    now = datetime.now(timezone.utc)
    vehicle = CarrierVehicle(
        id=uuid4(),
        carrier_id=carrier_id,
        created_at=now,
        updated_at=now,
    )
    _apply_vehicle_command(vehicle, command)
    try:
        db.add(vehicle)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail=f"Ya existe un vehículo registrado con la placa {command.plate}",
        ) from exc
    return _vehicle_response(db, carrier_id, vehicle.id)


@router.put("/profile/vehicles/{vehicle_id}", response_model=CarrierVehicleOut)
def update_profile_vehicle(
    vehicle_id: UUID,
    command: CarrierVehicleCommand,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Actualiza un vehículo del transportador autenticado."""
    carrier_id = _carrier_id_for(user)
    vehicle = db.get(CarrierVehicle, vehicle_id)
    if vehicle is None or vehicle.carrier_id != carrier_id:
        raise HTTPException(status_code=404, detail="El vehículo no existe")
    _ensure_plate_available(db, command.plate, exclude_vehicle_id=vehicle.id)
    _apply_vehicle_command(vehicle, command)
    vehicle.updated_at = datetime.now(timezone.utc)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail=f"Ya existe un vehículo registrado con la placa {command.plate}",
        ) from exc
    return _vehicle_response(db, carrier_id, vehicle.id)


@router.delete("/profile/vehicles/{vehicle_id}", status_code=204)
def delete_profile_vehicle(
    vehicle_id: UUID,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Elimina un vehículo del transportador autenticado."""
    carrier_id = _carrier_id_for(user)
    vehicle = db.get(CarrierVehicle, vehicle_id)
    if vehicle is None or vehicle.carrier_id != carrier_id:
        raise HTTPException(status_code=404, detail="El vehículo no existe")
    db.delete(vehicle)
    db.commit()
    return None


@router.get("/profile/photo")
def get_profile_photo(user: AuthenticatedUser = Depends(get_current_user), db: Session = Depends(get_db)):
    record = db.get(AppUser, UUID(user.id))
    if record is None or not record.is_active:
        raise HTTPException(status_code=401, detail="Usuario inactivo o inexistente")
    photo = user_photo_file(record.photo_path)
    if photo is None:
        raise HTTPException(status_code=404, detail="El usuario no tiene fotografía registrada")
    path, media_type = photo
    return FileResponse(
        path,
        media_type=media_type,
        headers={"Cache-Control": "private, no-store"},
    )


@router.patch("/profile", response_model=UserProfileOut)
def update_profile(
    command: UserProfileUpdateCommand,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = db.get(AppUser, UUID(user.id))
    if record is None or not record.is_active:
        raise HTTPException(status_code=401, detail="Usuario inactivo o inexistente")

    if command.name is not None:
        name = command.name.strip()
        if not name:
            raise HTTPException(status_code=422, detail="El nombre no puede estar vacío")
        record.name = name
    if command.phone is not None:
        record.phone = command.phone.strip()
    if command.company is not None:
        record.company = command.company.strip()
    if command.address is not None:
        record.address = command.address.strip()
    if command.city_id is not None:
        city = db.get(City, command.city_id.strip().upper())
        if city is None or not city.is_active or city.country is None or not city.country.is_active:
            raise HTTPException(status_code=422, detail="La ciudad seleccionada no está disponible")
        record.city_id = city.code
        record.city = city.name
        record.country = city.country.name
    if command.photo_data_url is not None:
        record.photo_path = store_user_photo(record.id, record.email, command.photo_data_url)
    record.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(record)
    return _profile_response(db, record)
