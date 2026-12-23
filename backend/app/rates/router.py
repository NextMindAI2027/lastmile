from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.auth.guards import require_permission
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.core.audit import audit_event, get_client_ip
from app.db.session import get_db
from app.rates.models import RateManagementSettings
from app.rates.schemas import (
    RateAccount,
    RateCategoryTariffs,
    RateManagementState,
    RateSettingsRead,
    RateUsage,
    UserRateItemOut,
    UserRatesRead,
)

router = APIRouter(prefix="/admin/rates", tags=["administración de tarifas"])
account_router = APIRouter(prefix="/account/rates", tags=["tarifas del usuario"])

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


RATE_CATEGORIES = ("comision", "vas", "suscripcion", "publicidad")


def _account_rate_item(category: str, item, source: str) -> UserRateItemOut:
    return UserRateItemOut(
        id=item.id,
        category=category,
        name=item.name,
        value=item.value,
        type=item.type,
        desc=item.desc,
        active=item.active,
        free_limit=item.free_limit,
        source=source,
    )


@account_router.get("", response_model=UserRatesRead)
def get_my_rates(
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
) -> UserRatesRead:
    usage: RateUsage = (
        "empresarial"
        if str(user.usage_type or "").strip().lower() == "empresarial"
        else "personal"
    )
    is_premium = (
        str(user.account_type or "").strip().lower() == "premium"
        or int(user.account_type_id or 1) == 2
    )
    account: RateAccount = "premium" if is_premium else "freemium"
    row = db.get(RateManagementSettings, RATE_SETTINGS_ID)
    if row is None:
        return UserRatesRead(
            configured=False,
            usage=usage,
            account=account,
            currency="COP",
            trm=1.0,
            trm_source="manual",
            items=[],
        )

    state = RateManagementState.model_validate(row.state)
    currency = state.currency.currency
    trm = state.currency.trm
    base = {
        "configured": True,
        "usage": usage,
        "account": account,
        "currency": currency,
        "trm": trm,
        "trm_source": state.currency.trm_source,
        "trm_last_update": state.currency.trm_last_update,
    }
    if account == "freemium":
        return UserRatesRead(**base, items=[])

    data = state.data.empresarial if usage == "empresarial" else state.data.personal
    tariffs: RateCategoryTariffs = (
        data.premium if account == "premium" else data.freemium
    )
    items: list[UserRateItemOut] = []
    seen: set[str] = set()

    def add_item(category: str, item, source: str) -> None:
        signature = f"{category}|{item.id}"
        if signature in seen:
            return
        seen.add(signature)
        items.append(_account_rate_item(category, item, source))

    for key in state.assignments.get(str(user.id), []):
        if "|" not in key:
            continue
        category, tariff_id = key.split("|", 1)
        if category not in RATE_CATEGORIES:
            continue
        category_items = getattr(tariffs, category)
        item = next((candidate for candidate in category_items if candidate.id == tariff_id), None)
        if item is not None:
            add_item(category, item, "assigned")

    if not items:
        for default in state.default_rates:
            if default.usage != usage or default.account != account:
                continue
            if default.category not in RATE_CATEGORIES:
                continue
            category_items = getattr(tariffs, default.category)
            wanted = default.tariff_name.strip().lower()
            item = next(
                (
                    candidate
                    for candidate in category_items
                    if candidate.name.strip().lower() == wanted
                ),
                None,
            )
            if item is not None:
                add_item(default.category, item, "default")

    return UserRatesRead(**base, items=items)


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
