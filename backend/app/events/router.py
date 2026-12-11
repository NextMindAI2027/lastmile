import hmac

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.auth.authorization import (
    ensure_event_stream_access,
    ensure_shipment_projection_access,
)
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.core.audit import audit_event, get_client_ip
from app.core.config import settings
from app.db.session import get_db
from app.events.catalog import AGGREGATE_TYPES
from app.events.models import ShipmentProjection
from app.events.schemas import EventCommand, EventRead, ShipmentRead
from app.events.commands import EventConflict, EventValidationError, append_event
from app.events.queries import list_events, list_shipments

router = APIRouter(tags=["eventos y envíos"])
_optional_bearer = HTTPBearer(auto_error=False)


def require_event_writer(
    credentials: HTTPAuthorizationCredentials | None = Depends(_optional_bearer),
    x_service_token: str | None = Header(default=None, alias="X-Service-Token"),
    db: Session = Depends(get_db),
) -> str:
    """Permite escribir eventos a administradores o servicios internos.

    Los procesos internos que llaman ``append_event`` directamente no pasan por
    este guard; aplica solo a la superficie HTTP.
    """
    configured_token = settings.events_service_token.strip()
    if x_service_token is not None:
        if configured_token and hmac.compare_digest(
            x_service_token.encode("utf-8"), configured_token.encode("utf-8")
        ):
            return settings.events_service_actor_id.strip() or "internal-service"
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Token de servicio inválido",
        )

    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Autenticación requerida",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = get_current_user(credentials, db)
    if not user.is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo administradores o servicios internos pueden escribir eventos",
        )
    return str(user.id)


def _resolve_actor_id(token_actor_id: str, requested: str | None) -> str:
    if requested is not None and requested.strip() != token_actor_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="El actor_id debe corresponder al usuario autenticado",
        )
    return token_actor_id


@router.post("/events", response_model=EventRead, status_code=status.HTTP_201_CREATED)
def record_event(
    command: EventCommand,
    request: Request,
    db: Session = Depends(get_db),
    token_actor_id: str = Depends(require_event_writer),
):
    actor_id = _resolve_actor_id(token_actor_id, command.actor_id)
    command = command.model_copy(update={"actor_id": actor_id})
    try:
        event = append_event(db, command)
    except EventConflict as exc:
        audit_event(
            action="event.write",
            outcome="conflict",
            actor_id=actor_id,
            aggregate_type=command.aggregate_type,
            aggregate_id=command.aggregate_id,
            event_type=command.event_type,
            detail=str(exc),
            client_ip=get_client_ip(request),
        )
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except EventValidationError as exc:
        audit_event(
            action="event.write",
            outcome="invalid",
            actor_id=actor_id,
            aggregate_type=command.aggregate_type,
            aggregate_id=command.aggregate_id,
            event_type=command.event_type,
            detail=str(exc),
            client_ip=get_client_ip(request),
        )
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    audit_event(
        action="event.write",
        outcome="success",
        actor_id=actor_id,
        aggregate_type=event.aggregate_type,
        aggregate_id=event.aggregate_id,
        event_type=event.event_type,
        version=event.version,
        client_ip=get_client_ip(request),
    )
    return event


@router.get("/events/{aggregate_type}/{aggregate_id}", response_model=list[EventRead])
def get_event_stream(aggregate_type: str, aggregate_id: str,
                     after_version: int = Query(default=0, ge=0),
                     db: Session = Depends(get_db),
                     user: AuthenticatedUser = Depends(get_current_user)):
    if aggregate_type not in AGGREGATE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Tipo de agregado no reconocido: {aggregate_type}",
        )
    ensure_event_stream_access(db, user, aggregate_type, aggregate_id)
    return list_events(db, aggregate_type, aggregate_id, after_version)


@router.get("/shipments", response_model=list[ShipmentRead])
def get_shipments(offset: int = Query(default=0, ge=0), limit: int = Query(default=50, ge=1, le=200),
                  db: Session = Depends(get_db),
                  user: AuthenticatedUser = Depends(get_current_user)):
    return list_shipments(db, offset, limit, user)


@router.get("/shipments/{shipment_id}", response_model=ShipmentRead)
def get_shipment(shipment_id: str, db: Session = Depends(get_db),
                 user: AuthenticatedUser = Depends(get_current_user)):
    shipment = db.get(ShipmentProjection, shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="Envío no encontrado")
    ensure_shipment_projection_access(user, shipment)
    return shipment
