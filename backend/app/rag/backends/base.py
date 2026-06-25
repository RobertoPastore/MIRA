"""Interfaccia comune dei backend di retrieval.

Ogni backend implementa `add(docs, ids)` e `search(query, k) -> list[str]`.
Questo permette alla piattaforma di scegliere il vector DB in fase di creazione
del RAG (Chroma default, FAISS, Qdrant local, o fallback NumPy/cosine).
"""
from __future__ import annotations

from abc import ABC, abstractmethod


class RetrieverBackend(ABC):
    """Contratto di un backend di retrieval vettoriale."""

    name: str = "base"

    def __init__(self, embedding_fn=None):
        # embedding_fn: callable (texts: list[str]) -> list[list[float]]
        self._embed_fn = embedding_fn

    @abstractmethod
    def add(self, documents: list[str], ids: list[str] | None = None) -> None:
        """Indicizza documenti (con eventuali id)."""

    @abstractmethod
    def search(self, query: str, k: int = 3) -> list[str]:
        """Restituisce i k documenti più simili alla query."""

    def _embed(self, texts: list[str]) -> list[list[float]]:
        """Calcola embedding usando la funzione fornita."""
        if self._embed_fn is None:
            raise RuntimeError("Nessuna funzione di embedding configurata per il backend.")
        return self._embed_fn(texts)
