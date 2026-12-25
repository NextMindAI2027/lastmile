from __future__ import annotations

from datetime import datetime, timezone
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.alarms.diagnostic import (
    GeofenceDiagnosticError,
    build_geofence_alarm_diagnostic,
)
from app.alarms.models import SystemAlarm
from app.alarms.schemas import AlarmGeofenceDiagnosticOut, SystemAlarmOut
from app.alarms.service import list_system_alarms
from app.auth.models import AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user, normalize_role
from app.core.audit import audit_event
from app.core.timezone import local_now, local_today
from app.db.session import get_db
from app.support.models import SupportTicket, SupportTicketComment, SupportTicketHistory
from app.support.schemas import (
    SupportSettingsRead,
    SupportSettingsUpdate,
    SupportTicketCommentCreate,
    SupportTicketCreate,
    SupportTicketDetailOut,
    SupportTicketSolutionCreate,
    SupportTicketSolutionOut,
    SupportTicketSummaryOut,
    SupportTicketUpdate,
)
from app.support.service import (
    PRIORITY_LABELS,
    PROCESS_NODE_LABELS,
    SCOPE_LABELS,
    STATUS_LABELS,
    get_support_settings,
    is_admin_user,
    save_support_email,
    send_ticket_creation_emails,
    send_ticket_solution_email,
    ticket_detail_out,
    ticket_summary_out,
)

router = APIRouter(prefix="/support", tags=["soporte"])
admin_router = APIRouter(prefix="/admin/support", tags=["administración de soporte"])


def _user_uuid(user: AuthenticatedUser) -> UUID:
    try:
        return UUID(user.id)
    except (ValueError, AttributeError) as exc:
        raise HTTPException(status_code=401, detail="Sesión inválida") from exc


def _next_ticket_code(db: Session) -> str:
    prefix = f"SUP-{local_now().year}-"
    count = int(
        db.scalar(
            select(func.count())
            .select_from(SupportTicket)
            .where(SupportTicket.code.like(f"{prefix}%"))
        )
        or 0
    )
    candidate = count + 1
    while True:
        code = f"{prefix}{candidate:04d}"
        exists = db.scalar(select(SupportTicket.id).where(SupportTicket.code == code))
        if exists is None:
            return code
        candidate += 1


def _add_history(
    db: Session,
    ticket: SupportTicket,
    actor_id: UUID | None,
    actor_name: str,
    event_type: str,
    *,
    from_value: str = "",
    to_value: str = "",
    detail: str = "",
    now: datetime | None = None,
) -> None:
    db.add(
        SupportTicketHistory(
            id=uuid4(),
            ticket_id=ticket.id,
            actor_id=actor_id,
            actor_name=actor_name,
            event_type=event_type,
            from_value=from_value,
            to_value=to_value,
            detail=detail,
            created_at=now or datetime.now(timezone.utc),
        )
    )


def _ticket_for_user(db: Session, ticket_id: str, user: AuthenticatedUser) -> SupportTicket:
    try:
        ticket_uuid = UUID(ticket_id)
    except (ValueError, AttributeError) as exc:
        raise HTTPException(status_code=404, detail="Ticket de soporte no encontrado") from exc
    ticket = db.get(SupportTicket, ticket_uuid)
    if ticket is None:
        raise HTTPException(status_code=404, detail="Ticket de soporte no encontrado")
    if not is_admin_user(user) and ticket.requester_id != _user_uuid(user):
        raise HTTPException(status_code=403, detail="No tienes acceso a este ticket de soporte")
    return ticket


def _comment_count(db: Session, ticket_id: UUID) -> int:
    return int(
        db.scalar(
            select(func.count())
            .select_from(SupportTicketComment)
            .where(SupportTicketComment.ticket_id == ticket_id)
        )
        or 0
    )


def _require_support_admin(user: AuthenticatedUser) -> None:
    if not is_admin_user(user):
        raise HTTPException(
            status_code=403,
            detail="Solo un administrador puede gestionar la configuración y las soluciones de soporte",
        )


@admin_router.get("/settings", response_model=SupportSettingsRead)
def get_support_admin_settings(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SupportSettingsRead:
    _require_support_admin(user)
    return get_support_settings(db)


@admin_router.get("/alarms", response_model=list[SystemAlarmOut])
def list_support_admin_alarms(
    limit: int = Query(default=100, ge=1, le=300),
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[SystemAlarmOut]:
    _require_support_admin(user)
    alarms = list_system_alarms(db, limit=limit)
    return [
        SystemAlarmOut(
            id=str(alarm.id),
            priority=alarm.priority,
            alarm_type=alarm.alarm_type,
            title=alarm.title,
            description=alarm.description or "",
            shipment_id=str(alarm.shipment_id) if alarm.shipment_id else None,
            shipment_code=(
                str(alarm.shipment_id).split("-", 1)[0].upper()
                if alarm.shipment_id
                else None
            ),
            details=alarm.details or {},
            created_at=alarm.created_at,
        )
        for alarm in alarms
    ]


@admin_router.get(
    "/alarms/{alarm_id}/geofence-diagnostic",
    response_model=AlarmGeofenceDiagnosticOut,
)
def get_support_admin_alarm_geofence_diagnostic(
    alarm_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AlarmGeofenceDiagnosticOut:
    _require_support_admin(user)
    try:
        alarm_uuid = UUID(alarm_id)
    except (ValueError, AttributeError) as exc:
        raise HTTPException(status_code=404, detail="Alarma no encontrada") from exc
    alarm = db.get(SystemAlarm, alarm_uuid)
    if alarm is None:
        raise HTTPException(status_code=404, detail="Alarma no encontrada")
    try:
        return build_geofence_alarm_diagnostic(db, alarm)
    except GeofenceDiagnosticError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@admin_router.put("/settings", response_model=SupportSettingsRead)
def update_support_admin_settings(
    command: SupportSettingsUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SupportSettingsRead:
    _require_support_admin(user)
    try:
        result = save_support_email(db, command.support_email, str(_user_uuid(user)))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    audit_event(
        "support_settings_update",
        "success",
        admin_id=user.id,
        support_email=result.support_email,
    )
    return result


@router.post("/tickets/{ticket_id}/solution", response_model=SupportTicketSolutionOut)
def send_support_ticket_solution(
    ticket_id: str,
    command: SupportTicketSolutionCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SupportTicketSolutionOut:
    _require_support_admin(user)
    try:
        ticket_uuid = UUID(ticket_id)
    except (ValueError, AttributeError) as exc:
        raise HTTPException(status_code=404, detail="Ticket de soporte no encontrado") from exc
    ticket = db.get(SupportTicket, ticket_uuid)
    if ticket is None:
        raise HTTPException(status_code=404, detail="Ticket de soporte no encontrado")

    actor_id = _user_uuid(user)
    actor_name = (user.name or user.email or "Administrador").strip()
    now = datetime.now(timezone.utc)
    previous_status = ticket.status
    new_status = "cerrado" if command.close_ticket else "resuelto"
    ticket.status = new_status
    ticket.resolved_at = ticket.resolved_at or now
    ticket.closed_at = now if command.close_ticket else None
    if ticket.assigned_to_id is None:
        ticket.assigned_to_id = actor_id
        ticket.assigned_to_name = actor_name
        _add_history(
            db,
            ticket,
            actor_id,
            actor_name,
            "assignment",
            from_value="Sin asignar",
            to_value=actor_name,
            now=now,
        )
    if previous_status != new_status:
        _add_history(
            db,
            ticket,
            actor_id,
            actor_name,
            "status",
            from_value=STATUS_LABELS.get(previous_status, previous_status),
            to_value=STATUS_LABELS.get(new_status, new_status),
            now=now,
        )
    db.add(
        SupportTicketComment(
            id=uuid4(),
            ticket_id=ticket.id,
            author_id=actor_id,
            author_name=actor_name,
            author_role=str(user.role or "administrador"),
            body=command.solution,
            is_internal=False,
            created_at=now,
        )
    )
    _add_history(
        db,
        ticket,
        actor_id,
        actor_name,
        "solution",
        from_value=STATUS_LABELS.get(previous_status, previous_status),
        to_value=STATUS_LABELS.get(new_status, new_status),
        detail="Solución enviada al usuario",
        now=now,
    )
    ticket.updated_at = now
    db.commit()
    db.refresh(ticket)

    email_sent, email_error = send_ticket_solution_email(ticket, command.solution)
    audit_event(
        "support_ticket_solution",
        "success",
        ticket_id=str(ticket.id),
        ticket_code=ticket.code,
        admin_id=str(actor_id),
        status=ticket.status,
        email_sent=email_sent,
    )
    return SupportTicketSolutionOut(
        ticket=ticket_detail_out(db, ticket, include_internal=True),
        email_sent=email_sent,
        email_error=email_error,
    )


@router.post("/tickets", response_model=SupportTicketDetailOut, status_code=status.HTTP_201_CREATED)
def create_support_ticket(
    command: SupportTicketCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SupportTicketDetailOut:
    user_id = _user_uuid(user)
    if command.scope == "process":
        node_key = (command.process_node or "").strip()
        if not node_key or node_key not in PROCESS_NODE_LABELS:
            raise HTTPException(
                status_code=422,
                detail="Selecciona un nodo válido del proceso del envío para el ticket",
            )
        node_label = PROCESS_NODE_LABELS[node_key]
    else:
        if command.process_node:
            raise HTTPException(
                status_code=422,
                detail="El soporte fuera del proceso no debe estar asociado a un nodo del flujo",
            )
        node_key = None
        node_label = ""

    if command.incident_date > local_today():
        raise HTTPException(
            status_code=422,
            detail="La fecha del inconveniente no puede ser futura",
        )

    now = datetime.now(timezone.utc)
    ticket = SupportTicket(
        id=uuid4(),
        code=_next_ticket_code(db),
        requester_id=user_id,
        requester_name=(user.name or user.email or "Usuario").strip(),
        requester_email=(user.email or "").strip().lower(),
        requester_role=str(user.role or "").strip(),
        scope=command.scope,
        process_node=node_key,
        process_node_label=node_label,
        description=command.description,
        incident_date=command.incident_date,
        involved_people=[person.model_dump() for person in command.involved_people],
        status="abierto",
        priority="media",
        email_status="pending",
        email_error="",
        created_at=now,
        updated_at=now,
    )
    db.add(ticket)
    _add_history(
        db,
        ticket,
        user_id,
        ticket.requester_name,
        "created",
        to_value=STATUS_LABELS["abierto"],
        detail=(
            f"Ticket creado para {node_label}"
            if node_key
            else "Ticket creado como Soporte fuera del proceso"
        ),
        now=now,
    )
    db.commit()
    db.refresh(ticket)

    send_ticket_creation_emails(db, ticket)
    ticket.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(ticket)

    audit_event(
        "support_ticket_create",
        "success",
        ticket_id=str(ticket.id),
        ticket_code=ticket.code,
        actor_id=str(user_id),
        scope=ticket.scope,
        process_node=ticket.process_node,
        email_status=ticket.email_status,
    )
    return ticket_detail_out(db, ticket, include_internal=is_admin_user(user))


@router.get("/tickets", response_model=list[SupportTicketSummaryOut])
def list_support_tickets(
    status_filter: str | None = Query(default=None, alias="status", max_length=20),
    scope: str | None = Query(default=None, max_length=16),
    query: str | None = Query(default=None, max_length=160),
    limit: int = Query(default=100, ge=1, le=300),
    offset: int = Query(default=0, ge=0),
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[SupportTicketSummaryOut]:
    statement = select(SupportTicket)
    if not is_admin_user(user):
        statement = statement.where(SupportTicket.requester_id == _user_uuid(user))
    if status_filter:
        if status_filter not in STATUS_LABELS:
            raise HTTPException(status_code=422, detail="Estado de ticket no válido")
        statement = statement.where(SupportTicket.status == status_filter)
    if scope:
        if scope not in SCOPE_LABELS:
            raise HTTPException(status_code=422, detail="Alcance de ticket no válido")
        statement = statement.where(SupportTicket.scope == scope)
    term = (query or "").strip()
    if term:
        pattern = f"%{term}%"
        statement = statement.where(
            or_(
                SupportTicket.code.ilike(pattern),
                SupportTicket.description.ilike(pattern),
                SupportTicket.process_node_label.ilike(pattern),
                SupportTicket.requester_name.ilike(pattern),
                SupportTicket.requester_email.ilike(pattern),
            )
        )
    statement = (
        statement.order_by(SupportTicket.created_at.desc(), SupportTicket.id.desc())
        .offset(offset)
        .limit(limit)
    )
    tickets = list(db.scalars(statement).all())
    return [
        ticket_summary_out(ticket, comment_count=_comment_count(db, ticket.id))
        for ticket in tickets
    ]


@router.get("/tickets/{ticket_id}", response_model=SupportTicketDetailOut)
def get_support_ticket(
    ticket_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SupportTicketDetailOut:
    ticket = _ticket_for_user(db, ticket_id, user)
    return ticket_detail_out(db, ticket, include_internal=is_admin_user(user))


@router.patch("/tickets/{ticket_id}", response_model=SupportTicketDetailOut)
def update_support_ticket(
    ticket_id: str,
    command: SupportTicketUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SupportTicketDetailOut:
    ticket = _ticket_for_user(db, ticket_id, user)
    actor_id = _user_uuid(user)
    actor_name = (user.name or user.email or "Usuario").strip()
    admin = is_admin_user(user)
    provided = command.model_fields_set

    if not admin:
        if "assigned_to_id" in provided or command.priority is not None:
            raise HTTPException(
                status_code=403,
                detail="Solo un administrador puede cambiar la prioridad o la asignación del ticket",
            )
        if command.status is not None and command.status not in {"abierto", "cerrado"}:
            raise HTTPException(
                status_code=403,
                detail="El solicitante solo puede cerrar o reabrir su ticket",
            )
        if command.status == "cerrado" and ticket.status == "cerrado":
            return ticket_detail_out(db, ticket, include_internal=False)
        if command.status == "abierto" and ticket.status not in {"resuelto", "cerrado"}:
            raise HTTPException(
                status_code=409,
                detail="Solo se puede reabrir un ticket resuelto o cerrado",
            )
        if command.status is None:
            raise HTTPException(status_code=422, detail="No hay cambios válidos para el ticket")

    now = datetime.now(timezone.utc)
    changed = False

    if command.status is not None and command.status != ticket.status:
        previous_status = ticket.status
        ticket.status = command.status
        if command.status == "resuelto":
            ticket.resolved_at = now
            ticket.closed_at = None
        elif command.status == "cerrado":
            ticket.resolved_at = ticket.resolved_at or now
            ticket.closed_at = now
        elif command.status in {"abierto", "en_proceso"}:
            ticket.resolved_at = None
            ticket.closed_at = None
        _add_history(
            db,
            ticket,
            actor_id,
            actor_name,
            "status",
            from_value=STATUS_LABELS.get(previous_status, previous_status),
            to_value=STATUS_LABELS.get(command.status, command.status),
            now=now,
        )
        changed = True

    if command.priority is not None and command.priority != ticket.priority:
        previous_priority = ticket.priority
        ticket.priority = command.priority
        _add_history(
            db,
            ticket,
            actor_id,
            actor_name,
            "priority",
            from_value=PRIORITY_LABELS.get(previous_priority, previous_priority),
            to_value=PRIORITY_LABELS.get(command.priority, command.priority),
            now=now,
        )
        changed = True

    if "assigned_to_id" in provided:
        raw_assigned = (command.assigned_to_id or "").strip()
        previous_assigned = ticket.assigned_to_name or "Sin asignar"
        if raw_assigned:
            try:
                assigned_uuid = UUID(raw_assigned)
            except ValueError as exc:
                raise HTTPException(status_code=422, detail="Administrador asignado no válido") from exc
            row = db.execute(
                select(AppUser.id, AppUser.name, AppUser.email, AppUser.role, AppUser.is_active).where(
                    AppUser.id == assigned_uuid
                )
            ).first()
            if (
                row is None
                or not row.is_active
                or normalize_role(str(row.role or "")) not in {"administrador", "admin"}
            ):
                raise HTTPException(
                    status_code=422,
                    detail="El ticket solo puede asignarse a un administrador activo",
                )
            new_name = (row.name or row.email or "Administrador").strip()
            if ticket.assigned_to_id != row.id:
                ticket.assigned_to_id = row.id
                ticket.assigned_to_name = new_name
                _add_history(
                    db,
                    ticket,
                    actor_id,
                    actor_name,
                    "assignment",
                    from_value=previous_assigned,
                    to_value=new_name,
                    now=now,
                )
                changed = True
        elif ticket.assigned_to_id is not None:
            ticket.assigned_to_id = None
            ticket.assigned_to_name = None
            _add_history(
                db,
                ticket,
                actor_id,
                actor_name,
                "assignment",
                from_value=previous_assigned,
                to_value="Sin asignar",
                now=now,
            )
            changed = True

    if changed:
        ticket.updated_at = now
        db.commit()
        db.refresh(ticket)
        audit_event(
            "support_ticket_update",
            "success",
            ticket_id=str(ticket.id),
            ticket_code=ticket.code,
            actor_id=str(actor_id),
            status=ticket.status,
            priority=ticket.priority,
        )
    return ticket_detail_out(db, ticket, include_internal=admin)


@router.post(
    "/tickets/{ticket_id}/comments",
    response_model=SupportTicketDetailOut,
    status_code=status.HTTP_201_CREATED,
)
def add_support_ticket_comment(
    ticket_id: str,
    command: SupportTicketCommentCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SupportTicketDetailOut:
    ticket = _ticket_for_user(db, ticket_id, user)
    admin = is_admin_user(user)
    if command.is_internal and not admin:
        raise HTTPException(
            status_code=403,
            detail="Solo un administrador puede registrar notas internas",
        )
    if not admin and ticket.status == "cerrado":
        raise HTTPException(
            status_code=409,
            detail="El ticket está cerrado; reábrelo para agregar comentarios",
        )

    actor_id = _user_uuid(user)
    actor_name = (user.name or user.email or "Usuario").strip()
    now = datetime.now(timezone.utc)
    db.add(
        SupportTicketComment(
            id=uuid4(),
            ticket_id=ticket.id,
            author_id=actor_id,
            author_name=actor_name,
            author_role=str(user.role or ""),
            body=command.body,
            is_internal=bool(command.is_internal and admin),
            created_at=now,
        )
    )
    _add_history(
        db,
        ticket,
        actor_id,
        actor_name,
        "comment",
        detail="Nota interna agregada" if command.is_internal and admin else "Comentario agregado",
        now=now,
    )
    ticket.updated_at = now
    db.commit()
    db.refresh(ticket)
    return ticket_detail_out(db, ticket, include_internal=admin)
