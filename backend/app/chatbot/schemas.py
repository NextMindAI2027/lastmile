from __future__ import annotations

import re
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

CONTEXT_KEY_PATTERN = re.compile(r"^[A-Za-z0-9_:>.\-]+$")


class ChatbotModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


def clean_context_key(value: str) -> str:
    cleaned = value.strip()
    if len(cleaned) < 2:
        raise ValueError("La clave de contexto es obligatoria")
    if len(cleaned) > 160:
        raise ValueError("La clave de contexto no puede superar 160 caracteres")
    if not CONTEXT_KEY_PATTERN.match(cleaned):
        raise ValueError("La clave de contexto contiene caracteres no permitidos")
    return cleaned


class ChatbotQaCreate(ChatbotModel):
    context_key: str = Field(min_length=2, max_length=160)
    context_label: str = Field(default="", max_length=255)
    question: str = Field(min_length=2, max_length=500)
    answer: str = Field(min_length=2, max_length=4000)

    @field_validator("context_key")
    @classmethod
    def validate_context_key(cls, value: str) -> str:
        return clean_context_key(value)

    @field_validator("context_label")
    @classmethod
    def clean_context_label(cls, value: str) -> str:
        return value.strip()

    @field_validator("question")
    @classmethod
    def clean_question(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("La pregunta debe tener al menos 2 caracteres")
        return cleaned

    @field_validator("answer")
    @classmethod
    def clean_answer(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("La respuesta debe tener al menos 2 caracteres")
        return cleaned


class ChatbotQaUpdate(ChatbotModel):
    context_label: str | None = Field(default=None, max_length=255)
    question: str | None = Field(default=None, min_length=2, max_length=500)
    answer: str | None = Field(default=None, min_length=2, max_length=4000)

    @field_validator("context_label")
    @classmethod
    def clean_context_label(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return value.strip()

    @field_validator("question")
    @classmethod
    def clean_question(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("La pregunta debe tener al menos 2 caracteres")
        return cleaned

    @field_validator("answer")
    @classmethod
    def clean_answer(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("La respuesta debe tener al menos 2 caracteres")
        return cleaned


class ChatbotQaOut(BaseModel):
    id: str
    context_key: str
    context_label: str = ""
    question: str
    answer: str
    created_at: datetime
    updated_at: datetime


class ChatbotAskRequest(ChatbotModel):
    context_key: str = Field(min_length=2, max_length=160)
    prompt: str = Field(min_length=1, max_length=1000)
    fallback_context_keys: list[str] = Field(default_factory=list, max_length=5)

    @field_validator("context_key")
    @classmethod
    def validate_context_key(cls, value: str) -> str:
        return clean_context_key(value)

    @field_validator("prompt")
    @classmethod
    def clean_prompt(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Debes escribir una pregunta")
        return cleaned

    @field_validator("fallback_context_keys")
    @classmethod
    def validate_fallback_keys(cls, values: list[str]) -> list[str]:
        cleaned: list[str] = []
        for value in values:
            key = clean_context_key(value)
            if key not in cleaned:
                cleaned.append(key)
        return cleaned


class ChatbotRelatedQuestion(BaseModel):
    id: str
    question: str


class ChatbotAskResponse(BaseModel):
    source: Literal["qa", "none"]
    context_key: str
    answer: str | None = None
    matched_question: str | None = None
    matched_context_key: str | None = None
    confidence: float | None = None
    related_questions: list[ChatbotRelatedQuestion] = Field(default_factory=list)
