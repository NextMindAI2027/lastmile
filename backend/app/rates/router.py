from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.auth.guards import require_permission
from app.auth.schemas import AuthenticatedUser
from app.core.audit import audit_event, get_client_ip
from app.db.session import get_db
from app.rates.models import RateManagementSettings
from app.rates.schemas import RateManagementState, RateSettingsRead

router = APIRouter(prefix="/admin/rates", tags=["administración de tarifas"])

RATE_SETTINGS_ID = 1
RATE_SETTINGS_SCHEMA_VERSION = 1


def _to_read(row: RateManagementSettings | None) -> RateSettingsRead:
    if row is None:
        return RateSettingsRead(configured=False)
    return RateSettingsRead(
        configured=True,
        state=RateManagementState.model_validate(row.state),
        schema_version=row.schema_version,
        updated_at=row.updated_at,
        updated_by=row.updated_by,
    )


@router.get("", response_model=RateSettingsRead)
def get_rate_settings(
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(require_permission("rate:read", admin_only=True)),
) -> RateSettingsRead:
    return _to_read(db.get(RateManagementSettings, RATE_SETTINGS_ID))


@router.put("", response_model=RateSettingsRead)
def save_rate_settings(
    command: RateManagementState,
    request: Request,
    db: Session = Depends(get_db),
    admin: AuthenticatedUser = Depends(require_permission("rate:manage", admin_only=True)),
) -> RateSettingsRead:
    row = db.get(RateManagementSettings, RATE_SETTINGS_ID)
    state = command.model_dump(mode="json", by_alias=True)
    now = datetime.now(timezone.utc)
    if row is None:
        row = RateManagementSettings(
            id=RATE_SETTINGS_ID,
            state=state,
            schema_version=RATE_SETTINGS_SCHEMA_VERSION,
            updated_by=admin.id,
            created_at=now,
            updated_at=now,
        )
        db.add(row)
    else:
        row.state = state
        row.schema_version = RATE_SETTINGS_SCHEMA_VERSION
        row.updated_by = admin.id
        row.updated_at = now
    db.commit()
    db.refresh(row)
    audit_event(
        "rate_settings_update",
        "success",
        admin_id=admin.id,
        schema_version=row.schema_version,
        ip=get_client_ip(request),
    )
    return _to_read(row)
