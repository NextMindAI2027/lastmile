from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import DateTime, Index, String, Text, UniqueConstraint, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class ChatbotQaEntry(Base):
    __tablename__ = "chatbot_qa_entries"
    __table_args__ = (
        UniqueConstraint(
            "context_key",
            "question_normalized",
            name="uq_chatbot_qa_entries_context_question",
        ),
        Index("ix_chatbot_qa_entries_context_updated", "context_key", "updated_at"),
    )

    id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    context_key: Mapped[str] = mapped_column(String(160), nullable=False)
    context_label: Mapped[str] = mapped_column(
        String(255), nullable=False, default="", server_default=""
    )
    question: Mapped[str] = mapped_column(String(500), nullable=False)
    answer: Mapped[str] = mapped_column(Text(), nullable=False)
    question_normalized: Mapped[str] = mapped_column(String(500), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )
