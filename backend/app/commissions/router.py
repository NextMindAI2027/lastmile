from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.guards import require_permission
from app.auth.models import AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.commissions.admin_service import (
    get_charge_shipment_detail,
    list_charge_shipments,
    send_account_statement,
    send_user_account_statement,
)
from app.commissions.finance_service import build_finance_dashboard, create_commission_collection
from app.commissions.models import CommissionAccount
from app.commissions.schemas import (
    AccountStatementSendOut,
    AdminChargeShipmentDetailOut,
    AdminChargeShipmentSummaryOut,
    AdminFinanceDashboardOut,
    CommissionAccountOut,
    CommissionAccountStatusCommand,
    CommissionCollectionCreate,
    CommissionCollectionOut,
    UserAccountStatementSendOut,
)
from app.commissions.service import ensure_commission_account, serialize_account
from app.core.audit import audit_event, get_client_ip
from app.db.session import get_db

router = APIRouter(prefix="/commissions", tags=["comisiones"])
admin_router = APIRouter(prefix="/admin/commissions", tags=["administración de comisiones"])


def _user_uuid(user: AuthenticatedUser) -> UUID:
    try:
        return UUID(user.id)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc


@router.get("/account", response_model=CommissionAccountOut)
def get_my_commission_account(
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    user_id = _user_uuid(user)
    record = db.get(AppUser, user_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    ensure_commission_account(db, user_id)
    result = serialize_account(db, record)
    db.commit()
    return result


@admin_router.get("/finance-dashboard", response_model=AdminFinanceDashboardOut)
def get_admin_finance_dashboard(
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(require_permission("transaction:read_all", admin_only=True)),
):
    return build_finance_dashboard(db)


@admin_router.post(
    "/users/{user_id}/account-statement",
    response_model=UserAccountStatementSendOut,
)
def send_admin_user_account_statement(
    user_id: UUID,
    db: Session = Depends(get_db),
    admin: AuthenticatedUser = Depends(require_permission("transaction:read_all", admin_only=True)),
):
    return send_user_account_statement(db, user_id, admin_id=admin.id)


@admin_router.post(
    "/accounts/{account_id}/collections",
    response_model=CommissionCollectionOut,
)
def create_admin_commission_collection(
    account_id: UUID,
    command: CommissionCollectionCreate,
    request: Request,
    db: Session = Depends(get_db),
    admin: AuthenticatedUser = Depends(require_permission("transaction:read_all", admin_only=True)),
):
    collection = create_commission_collection(db, account_id, command, admin_id=admin.id)
    db.commit()
    audit_event(
        "commission_collection_create",
        "success",
        admin_id=admin.id,
        collection_id=collection.id,
        account_id=collection.account_id,
        user_id=collection.user_id,
        amount=str(collection.amount),
        currency=collection.currency,
        method=collection.method,
        ip=get_client_ip(request),
    )
    return collection


@admin_router.get("/shipments", response_model=list[AdminChargeShipmentSummaryOut])
def list_admin_charge_shipments(
    query: str | None = Query(default=None, max_length=160),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(require_permission("transaction:read_all", admin_only=True)),
):
    return list_charge_shipments(db, query=query, limit=limit)


@admin_router.get("/shipments/{shipment_id}", response_model=AdminChargeShipmentDetailOut)
def get_admin_charge_shipment_detail(
    shipment_id: UUID,
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(require_permission("transaction:read_all", admin_only=True)),
):
    detail = get_charge_shipment_detail(db, shipment_id)
    if detail is None:
        raise HTTPException(status_code=404, detail="No se encontraron cobros para este envío")
    return detail


@admin_router.post(
    "/settlements/{settlement_id}/account-statement",
    response_model=AccountStatementSendOut,
)
def send_admin_account_statement(
    settlement_id: UUID,
    db: Session = Depends(get_db),
    admin: AuthenticatedUser = Depends(require_permission("transaction:read_all", admin_only=True)),
):
    return send_account_statement(db, settlement_id, admin_id=admin.id)


@admin_router.get("/accounts", response_model=list[CommissionAccountOut])
def list_commission_accounts(
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(require_permission("user:read_all", admin_only=True)),
):
    rows = list(
        db.scalars(
            select(CommissionAccount)
            .order_by(CommissionAccount.created_at.desc(), CommissionAccount.id.desc())
        )
    )
    result: list[CommissionAccountOut] = []
    for account in rows:
        user = db.get(AppUser, account.user_id)
        if user is None:
            continue
        result.append(serialize_account(db, user))
    return result


@admin_router.patch("/accounts/{user_id}/status", response_model=CommissionAccountOut)
def update_commission_account_status(
    user_id: UUID,
    command: CommissionAccountStatusCommand,
    db: Session = Depends(get_db),
    _admin: AuthenticatedUser = Depends(require_permission("user:manage", admin_only=True)),
):
    user = db.get(AppUser, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    account = ensure_commission_account(db, user_id)
    account.status = command.status
    account.updated_at = datetime.now(timezone.utc)
    db.flush()
    result = serialize_account(db, user)
    db.commit()
    return result
