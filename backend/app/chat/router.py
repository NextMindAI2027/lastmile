from datetime import datetime, timezone
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth.models import AppUser
from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user
from app.chat.models import ChatMessageRecord, ChatReadRecord
from app.chat.schemas import ChatMessageCreate, ChatMessageRead, ConversationRead
from app.db.session import get_db
from app.shipments.models import ShipmentRecord
from app.shipments.visibility import exclude_route_packages

router = APIRouter(tags=["chat"])


def _shipment_uuid(shipment_id: str) -> UUID:
    try:
        return UUID(shipment_id)
    except (ValueError, AttributeError) as exc:
        raise HTTPException(status_code=404, detail="Envío no encontrado") from exc


def _shipment_for_user(db: Session, user: AuthenticatedUser, shipment_id: str) -> ShipmentRecord:
    shipment = db.get(ShipmentRecord, _shipment_uuid(shipment_id))
    if shipment is None:
        raise HTTPException(status_code=404, detail="Envío no encontrado")
    if not user.is_admin:
        user_id = UUID(user.id)
        if user_id not in {shipment.remitente_id, shipment.destinatario_id, shipment.transportador_id}:
            raise HTTPException(status_code=403, detail="No participas en este envío")
    return shipment


def _message_out(record: ChatMessageRecord, author: AppUser | None) -> ChatMessageRead:
    role = "usuario"
    if author is not None:
        role = "receptor" if author.role == "destinatario" else author.role
    return ChatMessageRead(
        id=str(record.id),
        shipment_id=str(record.shipment_id),
        author_id=str(record.author_id),
        author_name=author.name if author is not None else "Usuario",
        author_role=role,
        body=record.body or "",
        attachments=record.attachments or [],
        created_at=record.created_at,
    )


@router.get("/shipments/{shipment_id}/messages", response_model=list[ChatMessageRead])
def list_shipment_messages(
    shipment_id: str,
    after: datetime | None = Query(default=None),
    limit: int = Query(default=200, ge=1, le=500),
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shipment = _shipment_for_user(db, user, shipment_id)
    statement = select(ChatMessageRecord).where(ChatMessageRecord.shipment_id == shipment.id)
    if after is not None:
        statement = statement.where(ChatMessageRecord.created_at > after)
    records = list(
        db.scalars(statement.order_by(ChatMessageRecord.created_at.asc()).limit(limit))
    )
    author_ids = {record.author_id for record in records}
    authors = {
        author.id: author
        for author in db.scalars(select(AppUser).where(AppUser.id.in_(author_ids)))
    } if author_ids else {}
    return [_message_out(record, authors.get(record.author_id)) for record in records]


@router.post(
    "/shipments/{shipment_id}/messages",
    response_model=ChatMessageRead,
    status_code=status.HTTP_201_CREATED,
)
def send_shipment_message(
    shipment_id: str,
    command: ChatMessageCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shipment = _shipment_for_user(db, user, shipment_id)
    if shipment.estado == "CERRADO":
        raise HTTPException(status_code=409, detail="El envío está cerrado y no admite nuevos mensajes")
    body = command.body.strip()
    if not body and not command.attachments:
        raise HTTPException(status_code=422, detail="Escribe un mensaje o adjunta un archivo")
    author = db.get(AppUser, UUID(user.id))
    if author is None or not author.is_active:
        raise HTTPException(status_code=401, detail="Usuario inactivo o inexistente")
    record = ChatMessageRecord(
        id=uuid4(),
        shipment_id=shipment.id,
        author_id=author.id,
        body=body,
        attachments=[attachment.model_dump() for attachment in command.attachments],
        created_at=datetime.now(timezone.utc),
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return _message_out(record, author)


@router.post("/shipments/{shipment_id}/messages/read", status_code=status.HTTP_204_NO_CONTENT)
def mark_shipment_messages_read(
    shipment_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shipment = _shipment_for_user(db, user, shipment_id)
    now = datetime.now(timezone.utc)
    record = db.get(ChatReadRecord, (shipment.id, UUID(user.id)))
    if record is None:
        record = ChatReadRecord(shipment_id=shipment.id, user_id=UUID(user.id), last_read_at=now)
        db.add(record)
    else:
        record.last_read_at = now
    db.commit()


@router.get("/chat/conversations", response_model=list[ConversationRead])
def list_conversations(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    statement = select(ShipmentRecord)
    if user.is_admin:
        pass
    elif user.role == "remitente":
        statement = statement.where(ShipmentRecord.remitente_id == UUID(user.id))
    elif user.role == "receptor":
        statement = statement.where(ShipmentRecord.destinatario_id == UUID(user.id))
    elif user.role == "transportista":
        statement = statement.where(ShipmentRecord.transportador_id == UUID(user.id))
    elif not user.is_admin:
        return []

    if not user.is_admin:
        statement = statement.where(
            ShipmentRecord.deleted_at.is_(None),
            ShipmentRecord.estado != "VENCIDO",
        )

    statement = exclude_route_packages(statement)

    if not user.is_admin:
        statement = statement.where(ShipmentRecord.estado != "CERRADO")
    shipments = list(
        db.scalars(statement.order_by(ShipmentRecord.created_at.desc()).limit(100))
    )
    user_id = UUID(user.id)
    conversations: list[ConversationRead] = []
    for shipment in shipments:
        last = db.scalar(
            select(ChatMessageRecord)
            .where(ChatMessageRecord.shipment_id == shipment.id)
            .order_by(ChatMessageRecord.created_at.desc())
            .limit(1)
        )
        read = db.get(ChatReadRecord, (shipment.id, user_id))
        unread_statement = select(func.count()).select_from(ChatMessageRecord).where(
            ChatMessageRecord.shipment_id == shipment.id,
            ChatMessageRecord.author_id != user_id,
        )
        if read is not None:
            unread_statement = unread_statement.where(ChatMessageRecord.created_at > read.last_read_at)
        unread = int(db.scalar(unread_statement) or 0)
        preview = ""
        if last is not None:
            preview = last.body.strip() or ("📎 Adjunto" if last.attachments else "")
        conversations.append(
            ConversationRead(
                shipment_id=str(shipment.id),
                code=str(shipment.id).split("-", 1)[0].upper(),
                origin=shipment.dir_recogida,
                destination=shipment.dir_entrega,
                status=shipment.estado,
                last_message=preview,
                last_message_at=last.created_at if last is not None else None,
                unread_count=unread,
            )
        )
    return conversations
