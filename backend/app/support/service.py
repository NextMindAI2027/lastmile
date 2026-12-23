from __future__ import annotations

import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.models import AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import normalize_role
from app.core.config import settings
from app.core.timezone import to_local
from app.email.service import send_email
from app.support.models import (
    SupportSettings,
    SupportTicket,
    SupportTicketComment,
    SupportTicketHistory,
)
from app.support.schemas import (
    SupportCommentOut,
    SupportHistoryOut,
    SupportPersonOut,
    SupportSettingsRead,
    SupportTicketDetailOut,
    SupportTicketSummaryOut,
    SupportUserOut,
)

logger = logging.getLogger(__name__)

TEMPLATES_DIR = Path(__file__).resolve().parents[1] / "email" / "templates"

PROCESS_NODE_LABELS: dict[str, str] = {
    "SELECCION": "Selección del tipo de envío",
    "CREACION": "Creación del envío",
    "EN_PUJA": "En puja",
    "PENDIENTE_RECOGIDA": "Pendiente de recogida",
    "EN_TRANSITO": "En tránsito",
    "ENTREGADO": "Entregado",
    "CERRADO": "Cerrado",
    "DEVOLUCION": "Devolución",
    "DEVOLUCION_EN_TRANSITO": "Devolución en tránsito",
    "DEVOLUCION_RECIBIDA": "Devolución recibida",
    "INCIDENTE": "Incidente",
    "NO_ENTREGADO": "No entregado",
    "VENCIDO": "Vencido",
    "CANCELADA": "Cancelada",
}

STATUS_LABELS: dict[str, str] = {
    "abierto": "Abierto",
    "en_proceso": "En proceso",
    "resuelto": "Resuelto",
    "cerrado": "Cerrado",
}

PRIORITY_LABELS: dict[str, str] = {
    "baja": "Baja",
    "media": "Media",
    "alta": "Alta",
    "critica": "Crítica",
}

SCOPE_LABELS: dict[str, str] = {
    "process": "Dentro del proceso del envío",
    "outside": "Soporte fuera del proceso",
}


def is_admin_user(user: AuthenticatedUser) -> bool:
    return bool(user.is_admin) or normalize_role(str(user.role or "")) in {"administrador", "admin"}


def format_datetime(value: datetime | None) -> str:
    if value is None:
        return "No registrada"
    return to_local(value).strftime("%d/%m/%Y %H:%M")


def format_date(value) -> str:
    return value.strftime("%d/%m/%Y") if value is not None else "No registrada"


def _people_out(raw_people: list[dict[str, Any]] | None) -> list[SupportPersonOut]:
    people: list[SupportPersonOut] = []
    for item in raw_people or []:
        if not isinstance(item, dict):
            continue
        people.append(
            SupportPersonOut(
                name=str(item.get("name") or ""),
                email=item.get("email") or None,
                role=item.get("role") or None,
            )
        )
    return people


def _user_out(ticket: SupportTicket) -> SupportUserOut:
    return SupportUserOut(
        id=str(ticket.requester_id),
        name=ticket.requester_name,
        email=ticket.requester_email,
        role=ticket.requester_role,
    )


def _assigned_out(ticket: SupportTicket, assigned_email: str = "") -> SupportUserOut | None:
    if ticket.assigned_to_id is None:
        return None
    return SupportUserOut(
        id=str(ticket.assigned_to_id),
        name=ticket.assigned_to_name or "Administrador",
        email=assigned_email,
        role="administrador",
    )


def ticket_summary_out(
    ticket: SupportTicket,
    *,
    comment_count: int = 0,
    assigned_email: str = "",
) -> SupportTicketSummaryOut:
    people = _people_out(ticket.involved_people)
    return SupportTicketSummaryOut(
        id=str(ticket.id),
        code=ticket.code,
        scope=ticket.scope,
        process_node=ticket.process_node,
        process_node_label=ticket.process_node_label or "",
        description=ticket.description,
        incident_date=ticket.incident_date,
        status=ticket.status,
        priority=ticket.priority,
        requester=_user_out(ticket),
        assigned_to=_assigned_out(ticket, assigned_email),
        involved_people_count=len(people),
        comment_count=comment_count,
        email_status=ticket.email_status,
        email_error=ticket.email_error or "",
        requester_notified_at=ticket.requester_notified_at,
        admin_notified_at=ticket.admin_notified_at,
        created_at=ticket.created_at,
        updated_at=ticket.updated_at,
        resolved_at=ticket.resolved_at,
        closed_at=ticket.closed_at,
    )


def ticket_detail_out(
    db: Session,
    ticket: SupportTicket,
    *,
    include_internal: bool,
) -> SupportTicketDetailOut:
    comments_query = select(SupportTicketComment).where(SupportTicketComment.ticket_id == ticket.id)
    if not include_internal:
        comments_query = comments_query.where(SupportTicketComment.is_internal.is_(False))
    comments = list(db.scalars(comments_query.order_by(SupportTicketComment.created_at.asc())).all())
    all_comment_count = int(
        db.scalar(
            select(func.count())
            .select_from(SupportTicketComment)
            .where(SupportTicketComment.ticket_id == ticket.id)
        )
        or 0
    )
    history = list(
        db.scalars(
            select(SupportTicketHistory)
            .where(SupportTicketHistory.ticket_id == ticket.id)
            .order_by(SupportTicketHistory.created_at.asc())
        ).all()
    )
    assigned_email = ""
    if ticket.assigned_to_id is not None:
        assigned_email = str(
            db.scalar(select(AppUser.email).where(AppUser.id == ticket.assigned_to_id)) or ""
        )
    summary = ticket_summary_out(
        ticket,
        comment_count=all_comment_count,
        assigned_email=assigned_email,
    )
    return SupportTicketDetailOut(
        **summary.model_dump(),
        involved_people=_people_out(ticket.involved_people),
        comments=[
            SupportCommentOut(
                id=str(comment.id),
                author_name=comment.author_name,
                author_role=comment.author_role,
                body=comment.body,
                is_internal=comment.is_internal,
                created_at=comment.created_at,
            )
            for comment in comments
        ],
        history=[
            SupportHistoryOut(
                id=str(event.id),
                event_type=event.event_type,
                actor_name=event.actor_name,
                from_value=event.from_value or "",
                to_value=event.to_value or "",
                detail=event.detail or "",
                created_at=event.created_at,
            )
            for event in history
        ],
    )


def _valid_email(value: str | None) -> str:
    email = str(value or "").strip()
    if email.count("@") != 1:
        return ""
    local, domain = email.split("@", 1)
    if not local or "." not in domain or domain.startswith(".") or domain.endswith("."):
        return ""
    return email.lower()


def _fallback_support_emails(db: Session) -> list[str]:
    rows = db.scalars(
        select(AppUser.email).where(
            AppUser.is_active.is_(True),
            func.lower(AppUser.role).in_(("admin", "administrador")),
        )
    ).all()
    emails: list[str] = []
    seen: set[str] = set()
    for raw in rows:
        email = _valid_email(raw)
        if email and email not in seen:
            seen.add(email)
            emails.append(email)
    configured = _valid_email(settings.admin_email)
    if configured and configured not in seen:
        seen.add(configured)
        emails.append(configured)
    return emails


def get_support_settings(db: Session) -> SupportSettingsRead:
    row = db.get(SupportSettings, 1)
    stored = _valid_email(row.support_email) if row is not None else ""
    fallback = _fallback_support_emails(db)
    return SupportSettingsRead(
        support_email=stored or (fallback[0] if fallback else ""),
        updated_at=row.updated_at if row is not None else None,
        updated_by=row.updated_by if row is not None else None,
    )


def save_support_email(db: Session, email: str, admin_id: str) -> SupportSettingsRead:
    cleaned = _valid_email(email)
    if not cleaned:
        raise ValueError("Ingresa un correo de soporte válido")
    now = datetime.now(timezone.utc)
    row = db.get(SupportSettings, 1)
    if row is None:
        row = SupportSettings(
            id=1,
            support_email=cleaned,
            updated_by=admin_id,
            updated_at=now,
        )
        db.add(row)
    else:
        row.support_email = cleaned
        row.updated_by = admin_id
        row.updated_at = now
    db.commit()
    db.refresh(row)
    return SupportSettingsRead(
        support_email=row.support_email,
        updated_at=row.updated_at,
        updated_by=row.updated_by,
    )


def admin_recipient_emails(db: Session) -> list[str]:
    row = db.get(SupportSettings, 1)
    configured_support = _valid_email(row.support_email) if row is not None else ""
    if configured_support:
        return [configured_support]
    return _fallback_support_emails(db)


def _email_context(ticket: SupportTicket) -> dict[str, Any]:
    base_url = settings.frontend_base_url
    people = _people_out(ticket.involved_people)
    node_label = ticket.process_node_label if ticket.scope == "process" else "Soporte fuera del proceso"
    return {
        "URL_LOGO": f"{base_url}/logo-envio-facil-email.png",
        "URL_SISTEMA": base_url,
        "NOMBRE_SOLICITANTE": ticket.requester_name or "Usuario",
        "CORREO_SOLICITANTE": ticket.requester_email,
        "ROL_SOLICITANTE": ticket.requester_role or "Usuario",
        "CODIGO_TICKET": ticket.code,
        "NODO_PROCESO": node_label or "Proceso del envío",
        "CODIGO_NODO": ticket.process_node or "FUERA_DEL_PROCESO",
        "ALCANCE": SCOPE_LABELS.get(ticket.scope, ticket.scope),
        "DESCRIPCION": ticket.description,
        "FECHA_INCIDENTE": format_date(ticket.incident_date),
        "FECHA_CREACION": format_datetime(ticket.created_at),
        "ESTADO": STATUS_LABELS.get(ticket.status, ticket.status),
        "PRIORIDAD": PRIORITY_LABELS.get(ticket.priority, ticket.priority),
        "PERSONAS": [
            {
                "name": person.name,
                "email": person.email or "No registrado",
                "role": person.role or "No especificado",
            }
            for person in people
        ],
        "CANTIDAD_PERSONAS": len(people),
    }


def send_ticket_creation_emails(db: Session, ticket: SupportTicket) -> None:
    """Envía la confirmación al solicitante y la alerta a los administradores."""
    context = _email_context(ticket)
    now = datetime.now(timezone.utc)
    requester_template = (TEMPLATES_DIR / "support_ticket_received.html").read_text(encoding="utf-8")
    admin_template = (TEMPLATES_DIR / "support_ticket_admin.html").read_text(encoding="utf-8")
    errors: list[str] = []
    requester_sent = False
    admin_sent = False

    if ticket.requester_email:
        try:
            send_email(
                to=ticket.requester_email,
                subject=f"Solicitud de soporte {ticket.code} recibida - Envío Fácil",
                template=requester_template,
                context=context,
            )
            requester_sent = True
        except Exception as exc:
            logger.exception("No fue posible enviar la confirmación del ticket %s", ticket.code)
            errors.append(f"Solicitante: {exc}")
    else:
        errors.append("Solicitante: no tiene correo registrado")

    admin_emails = admin_recipient_emails(db)
    if admin_emails:
        try:
            send_email(
                to=admin_emails,
                subject=f"Nuevo ticket de soporte {ticket.code} - {context['NODO_PROCESO']}",
                template=admin_template,
                context=context,
            )
            admin_sent = True
        except Exception as exc:
            logger.exception("No fue posible enviar la alerta administrativa del ticket %s", ticket.code)
            errors.append(f"Administrador: {exc}")
    else:
        errors.append("Administrador: no hay un correo administrativo configurado")

    ticket.requester_notified_at = now if requester_sent else None
    ticket.admin_notified_at = now if admin_sent else None
    if requester_sent and admin_sent:
        ticket.email_status = "sent"
    elif requester_sent or admin_sent:
        ticket.email_status = "partial"
    else:
        ticket.email_status = "failed"
    ticket.email_error = "; ".join(errors)


def send_ticket_solution_email(ticket: SupportTicket, solution: str) -> tuple[bool, str]:
    if not ticket.requester_email:
        return False, "El solicitante no tiene correo registrado"
    template = (TEMPLATES_DIR / "support_ticket_solution.html").read_text(encoding="utf-8")
    context = {
        **_email_context(ticket),
        "SOLUCION": solution,
        "FECHA_SOLUCION": format_datetime(datetime.now(timezone.utc)),
        "URL_SOPORTE": f"{settings.frontend_base_url}/app/configuracion",
    }
    try:
        send_email(
            to=ticket.requester_email,
            subject=f"Respuesta a tu ticket de soporte {ticket.code} - Envío Fácil",
            template=template,
            context=context,
        )
        return True, ""
    except Exception as exc:
        logger.exception("No fue posible enviar la solución del ticket %s", ticket.code)
        return False, str(exc)
