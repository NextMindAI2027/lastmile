from datetime import datetime, timezone
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.guards import require_permission
from app.auth.models import AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.db.session import get_db
from app.email.service import EmailError, send_email
from app.incidents.models import ShipmentIncidentRecord
from app.incidents.support import DriverIncidentNotificationRecord, IncidentSupportPlanRecord
from app.incidents.support_schemas import (
    DriverIncidentNotificationRead,
    IncidentSupportCandidate,
    IncidentSupportPlanCreate,
    IncidentSupportPlanRead,
)
from app.notifications.preferences import (
    INCIDENT_SUPPORT_REQUEST,
    is_notification_enabled,
)
from app.shipments.models import ShipmentContact, ShipmentRecord

router = APIRouter(prefix="/incident-support", tags=["apoyo de incidentes"])


def _shipment_code(shipment: ShipmentRecord) -> str:
    return str(shipment.id).split("-", 1)[0].upper()


def _plan_out(plan: IncidentSupportPlanRecord) -> IncidentSupportPlanRead:
    return IncidentSupportPlanRead(
        id=str(plan.id),
        incident_id=str(plan.incident_id),
        shipment_id=str(plan.shipment_id),
        status=plan.status,
        severity=plan.severity,
        package_intact=plan.package_intact,
        pickup_address=plan.pickup_address,
        pickup_latitude=float(plan.pickup_latitude) if plan.pickup_latitude is not None else None,
        pickup_longitude=float(plan.pickup_longitude) if plan.pickup_longitude is not None else None,
        destination_address=plan.destination_address,
        recipient_name=plan.recipient_name,
        recipient_phone=plan.recipient_phone,
        notes=plan.notes or "",
        notified_drivers=plan.notified_drivers,
        created_at=plan.created_at,
    )


@router.get("/candidates", response_model=list[IncidentSupportCandidate])
def list_support_candidates(
    _: AuthenticatedUser = Depends(require_permission("alert:manage", admin_only=True)),
    db: Session = Depends(get_db),
    include_critical: bool = Query(default=False),
):
    statement = (
        select(ShipmentIncidentRecord, ShipmentRecord, IncidentSupportPlanRecord)
        .join(ShipmentRecord, ShipmentRecord.id == ShipmentIncidentRecord.shipment_id)
        .outerjoin(IncidentSupportPlanRecord, IncidentSupportPlanRecord.incident_id == ShipmentIncidentRecord.id)
        .order_by(ShipmentIncidentRecord.created_at.desc())
    )
    if not include_critical:
        statement = statement.where(ShipmentIncidentRecord.severity != "critical")

    candidates: list[IncidentSupportCandidate] = []
    for incident, shipment, plan in db.execute(statement).all():
        contact = db.get(ShipmentContact, shipment.id)
        candidates.append(
            IncidentSupportCandidate(
                incident_id=str(incident.id),
                incident_code=incident.code,
                shipment_id=str(shipment.id),
                shipment_code=_shipment_code(shipment),
                severity=incident.severity,
                severity_label=incident.severity_label,
                description=incident.description,
                occurred_at=incident.occurred_at,
                incident_location=incident.location_address,
                incident_latitude=float(incident.latitude) if incident.latitude is not None else None,
                incident_longitude=float(incident.longitude) if incident.longitude is not None else None,
                destination_address=shipment.dir_entrega,
                recipient_name=shipment.nombre_resp_destino,
                recipient_phone=(contact.destination_phone if contact else "") or shipment.tercero_telefono or "",
                support_plan_status=plan.status if plan else None,
            )
        )
    return candidates


@router.post("/{incident_id}/plans", response_model=IncidentSupportPlanRead, status_code=status.HTTP_201_CREATED)
def create_support_plan(
    incident_id: str,
    command: IncidentSupportPlanCreate,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    admin: AuthenticatedUser = Depends(require_permission("alert:manage", admin_only=True)),
    db: Session = Depends(get_db),
):
    try:
        incident_uuid = UUID(incident_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Incidente no encontrado") from exc

    incident = db.get(ShipmentIncidentRecord, incident_uuid)
    if incident is None:
        raise HTTPException(status_code=404, detail="Incidente no encontrado")
    if incident.severity == "critical":
        raise HTTPException(status_code=422, detail="Los incidentes críticos requieren atención especializada")
    if not command.package_intact:
        raise HTTPException(status_code=422, detail="El plan de apoyo solo aplica cuando el paquete está intacto")

    if idempotency_key:
        replay = db.scalar(
            select(IncidentSupportPlanRecord).where(IncidentSupportPlanRecord.idempotency_key == idempotency_key)
        )
        if replay:
            return _plan_out(replay)

    existing = db.scalar(
        select(IncidentSupportPlanRecord).where(IncidentSupportPlanRecord.incident_id == incident.id)
    )
    if existing:
        return _plan_out(existing)

    shipment = db.get(ShipmentRecord, incident.shipment_id)
    if shipment is None:
        raise HTTPException(status_code=404, detail="Envío asociado no encontrado")
    pickup_address = (incident.location_address or "").strip()
    if not pickup_address and incident.latitude is not None and incident.longitude is not None:
        pickup_address = f"Lat {float(incident.latitude):.6f}, Lon {float(incident.longitude):.6f}"
    if not pickup_address:
        raise HTTPException(status_code=422, detail="El incidente debe tener una ubicación para crear el plan")

    now = datetime.now(timezone.utc)
    plan = IncidentSupportPlanRecord(
        id=uuid4(),
        incident_id=incident.id,
        shipment_id=shipment.id,
        created_by=UUID(admin.id),
        status="OPEN",
        severity=incident.severity,
        package_intact=command.package_intact,
        pickup_address=pickup_address,
        pickup_latitude=incident.latitude,
        pickup_longitude=incident.longitude,
        destination_address=shipment.dir_entrega,
        recipient_name=shipment.nombre_resp_destino,
        recipient_phone="",
        notes=command.notes.strip(),
        idempotency_key=idempotency_key,
        notified_drivers=0,
        created_at=now,
        updated_at=now,
    )
    contact = db.get(ShipmentContact, shipment.id)
    plan.recipient_phone = (contact.destination_phone if contact else "") or shipment.tercero_telefono or ""
    db.add(plan)
    db.flush()

    drivers = [
        driver
        for driver in db.scalars(
            select(AppUser).where(AppUser.role == "transportista", AppUser.is_active.is_(True))
        ).all()
        if is_notification_enabled(db, driver.id, INCIDENT_SUPPORT_REQUEST)
    ]
    title = f"Apoyo requerido para el envío {_shipment_code(shipment)}"
    message = (
        f"Recoger paquete intacto en {pickup_address} y llevarlo a {shipment.dir_entrega}. "
        f"Incidente {incident.code} ({incident.severity_label})."
    )
    for driver in drivers:
        db.add(
            DriverIncidentNotificationRecord(
                id=uuid4(),
                support_plan_id=plan.id,
                driver_id=driver.id,
                shipment_id=shipment.id,
                title=title,
                message=message,
                read=False,
                created_at=now,
            )
        )
    plan.notified_drivers = len(drivers)

    emails = [driver.email.strip() for driver in drivers if (driver.email or "").strip()]
    if emails:
        try:
            send_email(
                to=emails,
                subject=title,
                template="<p>{{ message }}</p>",
                context={"message": message},
            )
        except EmailError:
            # La notificación interna ya quedó persistida; el correo no bloquea el plan.
            pass

    db.commit()
    db.refresh(plan)
    return _plan_out(plan)


@router.get("/mine", response_model=list[DriverIncidentNotificationRead])
def list_my_incident_notifications(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.role != "transportista" and not user.is_admin:
        raise HTTPException(status_code=403, detail="Solo los transportadores reciben avisos de apoyo")
    statement = select(DriverIncidentNotificationRecord).order_by(
        DriverIncidentNotificationRecord.created_at.desc()
    )
    if not user.is_admin:
        statement = statement.where(DriverIncidentNotificationRecord.driver_id == UUID(user.id))
    records = db.scalars(statement).all()
    return [DriverIncidentNotificationRead(
        id=str(record.id),
        support_plan_id=str(record.support_plan_id),
        shipment_id=str(record.shipment_id),
        title=record.title,
        message=record.message,
        read=record.read,
        created_at=record.created_at,
    ) for record in records]
