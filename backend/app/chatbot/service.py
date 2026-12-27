from __future__ import annotations

import re
import unicodedata
from datetime import datetime, timezone
from difflib import SequenceMatcher
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.chatbot.models import ChatbotQaEntry
from app.chatbot.schemas import (
    ChatbotAskRequest,
    ChatbotAskResponse,
    ChatbotQaCreate,
    ChatbotQaOut,
    ChatbotQaUpdate,
    ChatbotRelatedQuestion,
)

MATCH_THRESHOLD = 0.52
FALLBACK_PENALTY = 0.08
MAX_FALLBACK_CONTEXTS = 5
MAX_RELATED_QUESTIONS = 8


class DuplicateQuestionError(ValueError):
    pass

_STOPWORDS = {
    "a",
    "al",
    "algo",
    "algunas",
    "algunos",
    "ante",
    "antes",
    "como",
    "con",
    "contra",
    "cual",
    "cuales",
    "cuando",
    "de",
    "debe",
    "deben",
    "debo",
    "del",
    "desde",
    "donde",
    "el",
    "ella",
    "ellas",
    "ellos",
    "en",
    "entre",
    "era",
    "es",
    "esa",
    "esas",
    "ese",
    "eso",
    "esos",
    "esta",
    "estan",
    "estas",
    "este",
    "esto",
    "estos",
    "fue",
    "ha",
    "hace",
    "hacer",
    "hago",
    "hasta",
    "hay",
    "la",
    "las",
    "le",
    "les",
    "lo",
    "los",
    "me",
    "mi",
    "mis",
    "mucho",
    "muy",
    "no",
    "nos",
    "o",
    "otra",
    "otro",
    "para",
    "pero",
    "poco",
    "por",
    "porque",
    "puede",
    "pueden",
    "puedo",
    "que",
    "quien",
    "se",
    "ser",
    "si",
    "sin",
    "sobre",
    "su",
    "sus",
    "tambien",
    "te",
    "tiene",
    "tienen",
    "todo",
    "tu",
    "tus",
    "u",
    "un",
    "una",
    "unas",
    "uno",
    "unos",
    "y",
    "ya",
    "yo",
}

_SUFFIXES = (
    "aciones",
    "acion",
    "amientos",
    "amiento",
    "ando",
    "iendo",
    "ados",
    "adas",
    "idos",
    "idas",
    "ado",
    "ada",
    "ido",
    "ida",
    "ar",
    "er",
    "ir",
    "es",
    "as",
    "os",
    "s",
    "o",
    "a",
    "e",
)
_NON_WORD = re.compile(r"[^a-z0-9\s]+")
_SPACES = re.compile(r"\s+")


def normalize_question(value: str) -> str:
    decomposed = unicodedata.normalize("NFD", value.lower())
    without_accents = "".join(char for char in decomposed if unicodedata.category(char) != "Mn")
    cleaned = _NON_WORD.sub(" ", without_accents)
    return _SPACES.sub(" ", cleaned).strip()


def _stem(token: str) -> str:
    for suffix in _SUFFIXES:
        if token.endswith(suffix) and len(token) - len(suffix) >= 3:
            return token[: -len(suffix)]
    return token


def _tokens(value: str) -> set[str]:
    normalized = normalize_question(value)
    tokens = {token for token in normalized.split() if token and token not in _STOPWORDS}
    if not tokens:
        tokens = set(normalized.split())
    return {_stem(token) for token in tokens}


def _score(query_normalized: str, query_tokens: set[str], entry: ChatbotQaEntry) -> float:
    entry_normalized = entry.question_normalized
    if not query_normalized or not entry_normalized:
        return 0.0
    if query_normalized == entry_normalized:
        return 1.0
    sequence = SequenceMatcher(None, query_normalized, entry_normalized).ratio()
    entry_tokens = _tokens(entry.question)
    if not query_tokens or not entry_tokens:
        return sequence * 0.9
    intersection = len(query_tokens & entry_tokens)
    if intersection == 0:
        return sequence * 0.8
    coverage = intersection / len(query_tokens)
    precision = intersection / len(entry_tokens)
    jaccard = intersection / len(query_tokens | entry_tokens)
    overlap = 0.55 * coverage + 0.25 * precision + 0.2 * jaccard
    return max(sequence * 0.8, overlap)


def qa_out(entry: ChatbotQaEntry) -> ChatbotQaOut:
    return ChatbotQaOut(
        id=str(entry.id),
        context_key=entry.context_key,
        context_label=entry.context_label or "",
        question=entry.question,
        answer=entry.answer,
        created_at=entry.created_at,
        updated_at=entry.updated_at,
    )


def list_qa(db: Session, context_key: str | None = None) -> list[ChatbotQaEntry]:
    statement = select(ChatbotQaEntry)
    if context_key:
        statement = statement.where(ChatbotQaEntry.context_key == context_key)
    statement = statement.order_by(
        ChatbotQaEntry.context_key.asc(),
        ChatbotQaEntry.updated_at.desc(),
        ChatbotQaEntry.question.asc(),
    )
    return list(db.scalars(statement).all())


def _duplicate_message() -> str:
    return "Ya existe una pregunta con el mismo texto en este contexto"


def _has_duplicate(
    db: Session,
    context_key: str,
    question_normalized: str,
    exclude_id: object | None = None,
) -> bool:
    statement = select(ChatbotQaEntry.id).where(
        ChatbotQaEntry.context_key == context_key,
        ChatbotQaEntry.question_normalized == question_normalized,
    )
    if exclude_id is not None:
        statement = statement.where(ChatbotQaEntry.id != exclude_id)
    return db.scalar(statement) is not None


def create_qa(db: Session, payload: ChatbotQaCreate) -> ChatbotQaEntry:
    question_normalized = normalize_question(payload.question)
    if not question_normalized:
        raise ValueError("La pregunta no contiene texto válido")
    if _has_duplicate(db, payload.context_key, question_normalized):
        raise DuplicateQuestionError(_duplicate_message())
    now = datetime.now(timezone.utc)
    entry = ChatbotQaEntry(
        id=uuid4(),
        context_key=payload.context_key,
        context_label=payload.context_label,
        question=payload.question,
        answer=payload.answer,
        question_normalized=question_normalized,
        created_at=now,
        updated_at=now,
    )
    db.add(entry)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise DuplicateQuestionError(_duplicate_message()) from exc
    db.refresh(entry)
    return entry


def update_qa(db: Session, entry_id: str, payload: ChatbotQaUpdate) -> ChatbotQaEntry:
    try:
        entry_uuid = UUID(entry_id)
    except (ValueError, AttributeError) as exc:
        raise LookupError("Pregunta de chatbot no encontrada") from exc
    entry = db.get(ChatbotQaEntry, entry_uuid)
    if entry is None:
        raise LookupError("Pregunta de chatbot no encontrada")
    if payload.context_label is not None:
        entry.context_label = payload.context_label
    if payload.question is not None:
        question_normalized = normalize_question(payload.question)
        if not question_normalized:
            raise ValueError("La pregunta no contiene texto válido")
        if _has_duplicate(db, entry.context_key, question_normalized, exclude_id=entry.id):
            raise DuplicateQuestionError(_duplicate_message())
        entry.question = payload.question
        entry.question_normalized = question_normalized
    if payload.answer is not None:
        entry.answer = payload.answer
    entry.updated_at = datetime.now(timezone.utc)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise DuplicateQuestionError(_duplicate_message()) from exc
    db.refresh(entry)
    return entry


def delete_qa(db: Session, entry_id: str) -> None:
    try:
        entry_uuid = UUID(entry_id)
    except (ValueError, AttributeError) as exc:
        raise LookupError("Pregunta de chatbot no encontrada") from exc
    entry = db.get(ChatbotQaEntry, entry_uuid)
    if entry is None:
        raise LookupError("Pregunta de chatbot no encontrada")
    db.delete(entry)
    db.commit()


def _related_questions(entries: list[ChatbotQaEntry]) -> list[ChatbotRelatedQuestion]:
    seen: set[str] = set()
    related: list[ChatbotRelatedQuestion] = []
    for entry in entries:
        normalized = entry.question_normalized
        if normalized in seen:
            continue
        seen.add(normalized)
        related.append(ChatbotRelatedQuestion(id=str(entry.id), question=entry.question))
        if len(related) >= MAX_RELATED_QUESTIONS:
            break
    return related


def answer_question(db: Session, payload: ChatbotAskRequest) -> ChatbotAskResponse:
    candidate_keys = [payload.context_key]
    for key in payload.fallback_context_keys:
        if key not in candidate_keys:
            candidate_keys.append(key)
    candidate_keys = candidate_keys[: 1 + MAX_FALLBACK_CONTEXTS]

    entries_by_context: dict[str, list[ChatbotQaEntry]] = {key: [] for key in candidate_keys}
    entries = list(
        db.scalars(
            select(ChatbotQaEntry)
            .where(ChatbotQaEntry.context_key.in_(candidate_keys))
            .order_by(ChatbotQaEntry.updated_at.desc(), ChatbotQaEntry.question.asc())
        ).all()
    )
    for entry in entries:
        entries_by_context.setdefault(entry.context_key, []).append(entry)

    query_normalized = normalize_question(payload.prompt)
    query_tokens = _tokens(payload.prompt)
    best_entry: ChatbotQaEntry | None = None
    best_adjusted = -1.0
    best_score = 0.0
    for index, key in enumerate(candidate_keys):
        penalty = index * FALLBACK_PENALTY
        for entry in entries_by_context.get(key, []):
            score = _score(query_normalized, query_tokens, entry)
            if score < MATCH_THRESHOLD:
                continue
            adjusted = score - penalty
            if adjusted > best_adjusted:
                best_adjusted = adjusted
                best_score = score
                best_entry = entry

    related_entries: list[ChatbotQaEntry] = []
    for key in candidate_keys:
        related_entries.extend(entries_by_context.get(key, []))
    related = _related_questions(related_entries)

    if best_entry is None:
        return ChatbotAskResponse(
            source="none",
            context_key=payload.context_key,
            related_questions=related,
        )

    return ChatbotAskResponse(
        source="qa",
        context_key=payload.context_key,
        answer=best_entry.answer,
        matched_question=best_entry.question,
        matched_context_key=best_entry.context_key,
        confidence=round(best_score, 4),
        related_questions=related,
    )
