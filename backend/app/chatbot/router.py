from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.auth.guards import require_admin
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user, normalize_role
from app.chatbot import service
from app.chatbot.schemas import (
    ChatbotAskRequest,
    ChatbotAskResponse,
    ChatbotQaCreate,
    ChatbotQaOut,
    ChatbotQaUpdate,
)
from app.core.audit import audit_event
from app.db.session import get_db

router = APIRouter(prefix="/chatbot", tags=["chatbot"])
admin_router = APIRouter(prefix="/admin/chatbot", tags=["administración de chatbot"])

PARTICIPANT_ROLES = {"remitente", "transportista", "receptor"}
DASHBOARD_ROLES = {"remitente", "transportista", "receptor"}


def _is_admin_user(user: AuthenticatedUser) -> bool:
    return bool(user.is_admin) or normalize_role(str(user.role or "")) in {"administrador", "admin"}


def _context_allowed(user: AuthenticatedUser, context_key: str) -> bool:
    if _is_admin_user(user):
        return True
    role = normalize_role(str(user.role or ""))
    if context_key.startswith("dashboard:"):
        return context_key.split(":", 1)[1] in DASHBOARD_ROLES and context_key.split(":", 1)[1] == role
    if context_key.startswith("creation:"):
        return role == "remitente"
    if context_key.startswith("process:"):
        return role in PARTICIPANT_ROLES
    return False


def _require_context_access(user: AuthenticatedUser, context_key: str) -> None:
    if not _context_allowed(user, context_key):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tienes acceso a este contexto del chatbot",
        )


@router.post("/ask", response_model=ChatbotAskResponse)
def ask_chatbot(
    payload: ChatbotAskRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ChatbotAskResponse:
    _require_context_access(user, payload.context_key)
    fallback_keys = [key for key in payload.fallback_context_keys if _context_allowed(user, key)]
    if fallback_keys != payload.fallback_context_keys:
        payload = payload.model_copy(update={"fallback_context_keys": fallback_keys})
    return service.answer_question(db, payload)


@admin_router.get("/qa", response_model=list[ChatbotQaOut])
def list_chatbot_qa(
    context_key: str | None = Query(default=None, max_length=160),
    _admin: AuthenticatedUser = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[ChatbotQaOut]:
    cleaned_key = context_key.strip() if context_key else None
    return [service.qa_out(entry) for entry in service.list_qa(db, cleaned_key)]


@admin_router.post(
    "/qa",
    response_model=ChatbotQaOut,
    status_code=status.HTTP_201_CREATED,
)
def create_chatbot_qa(
    payload: ChatbotQaCreate,
    admin: AuthenticatedUser = Depends(require_admin),
    db: Session = Depends(get_db),
) -> ChatbotQaOut:
    try:
        entry = service.create_qa(db, payload)
    except service.DuplicateQuestionError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    audit_event(
        "chatbot_qa_create",
        "success",
        admin_id=admin.id,
        context_key=entry.context_key,
        qa_id=str(entry.id),
    )
    return service.qa_out(entry)


@admin_router.put("/qa/{qa_id}", response_model=ChatbotQaOut)
def update_chatbot_qa(
    qa_id: str,
    payload: ChatbotQaUpdate,
    admin: AuthenticatedUser = Depends(require_admin),
    db: Session = Depends(get_db),
) -> ChatbotQaOut:
    try:
        entry = service.update_qa(db, qa_id, payload)
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except service.DuplicateQuestionError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    audit_event(
        "chatbot_qa_update",
        "success",
        admin_id=admin.id,
        context_key=entry.context_key,
        qa_id=str(entry.id),
    )
    return service.qa_out(entry)


@admin_router.delete("/qa/{qa_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_chatbot_qa(
    qa_id: str,
    admin: AuthenticatedUser = Depends(require_admin),
    db: Session = Depends(get_db),
) -> Response:
    try:
        service.delete_qa(db, qa_id)
    except LookupError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    audit_event("chatbot_qa_delete", "success", admin_id=admin.id, qa_id=qa_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
