"""Schema Pydantic per RAG."""
from __future__ import annotations

from pydantic import BaseModel, Field


class RagCreate(BaseModel):
    name: str
    backend: str = "chroma"  # chroma | faiss | qdrant | numpy
    embedding_model: str | None = None


class RagOut(BaseModel):
    id: int
    name: str
    backend: str
    embedding_model: str | None = None


class RagDocIn(BaseModel):
    content: str


class RagSearchIn(BaseModel):
    query: str
    k: int = 3


class RagSearchOut(BaseModel):
    documents: list[str]


class RagAskIn(BaseModel):
    query: str
    k: int = 3


class RagAskOut(BaseModel):
    answer: str
    documents: list[str]
    document_names: list[str] = Field(default_factory=list)
