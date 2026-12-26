from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.auth.guards import require_admin
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.core.audit import audit_event, get_client_ip
from app.db.session import get_db
from app.system_settings import service
from app.system_settings.schemas import (
    AdminSystemSettingsRead,
    DatabaseConfigRead,
    DatabaseConfigUpdate,
    DatabaseTestResult,
    EmailConfigRead,
    EmailConfigUpdate,
    GlobalSettingsRead,
    GlobalSettingsUpdate,
    MenuConfig,
    MenuOptionsRead,
)

router = APIRouter(prefix="/admin/settings", tags=["configuración del sistema"])
menu_router = APIRouter(prefix="/menu", tags=["menú"])


def _handle_update_error(exc: service.SettingsUpdateError) -> HTTPException:
    return HTTPException(status_code=422, detail=str(exc))


@router.get("", response_model=AdminSystemSettingsRead)
def get_system_settings(
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(require_admin),
) -> AdminSystemSettingsRead:
    return service.get_settings(db)


@router.put("/menu", response_model=MenuConfig)
def update_menu_settings(
    command: MenuConfig,
    request: Request,
    db: Session = Depends(get_db),
    admin: AuthenticatedUser = Depends(require_admin),
) -> MenuConfig:
    result = service.update_menu_config(db, command, admin_id=admin.id)
    audit_event(
        "system_settings_menu_update",
        "success",
        admin_id=admin.id,
        ip=get_client_ip(request),
    )
    return result


@menu_router.get("/options", response_model=MenuOptionsRead)
def get_menu_options(
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
) -> MenuOptionsRead:
    return service.resolve_menu_options(db, user)


@router.put("/email", response_model=EmailConfigRead)
def update_email_settings(
    command: EmailConfigUpdate,
    request: Request,
    db: Session = Depends(get_db),
    admin: AuthenticatedUser = Depends(require_admin),
) -> EmailConfigRead:
    try:
        result = service.update_email_config(db, command, admin_id=admin.id)
    except service.SettingsUpdateError as exc:
        raise _handle_update_error(exc) from exc
    audit_event(
        "system_settings_email_update",
        "success",
        admin_id=admin.id,
        enabled=result.enabled,
        ip=get_client_ip(request),
    )
    return result


@router.put("/global", response_model=GlobalSettingsRead)
def update_global_settings(
    command: GlobalSettingsUpdate,
    request: Request,
    db: Session = Depends(get_db),
    admin: AuthenticatedUser = Depends(require_admin),
) -> GlobalSettingsRead:
    try:
        result = service.update_global_config(db, command, admin_id=admin.id)
    except service.SettingsUpdateError as exc:
        raise _handle_update_error(exc) from exc
    audit_event(
        "system_settings_global_update",
        "success",
        admin_id=admin.id,
        is_doble_opt_in=result.is_doble_opt_in,
        is_transition_emails=result.is_transition_emails,
        is_guest=result.is_guest,
        validate_delivery_location=result.validate_delivery_location,
        timezone=result.timezone,
        ip=get_client_ip(request),
    )
    return result


@router.put("/database", response_model=DatabaseConfigRead)
def update_database_settings(
    command: DatabaseConfigUpdate,
    request: Request,
    db: Session = Depends(get_db),
    admin: AuthenticatedUser = Depends(require_admin),
) -> DatabaseConfigRead:
    try:
        result = service.update_database_config(db, command, admin_id=admin.id)
    except service.SettingsUpdateError as exc:
        raise _handle_update_error(exc) from exc
    audit_event(
        "system_settings_database_update",
        "success",
        admin_id=admin.id,
        host=result.host,
        database=result.database,
        ip=get_client_ip(request),
    )
    return result


@router.post("/database/test", response_model=DatabaseTestResult)
def test_database_settings(
    command: DatabaseConfigUpdate | None = None,
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(require_admin),
) -> DatabaseTestResult:
    return service.test_database_config(db, command)
