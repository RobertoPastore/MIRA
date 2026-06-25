"""Retriever unificato (cella 3 del notebook).

Espone `search_kb(query, k) -> str(JSON)`, esattamente come nel notebook,
ma seleziona il backend (Chroma/FAISS/Qdrant/NumPy) in base alla configurazione
del RAG. `USE_CHROMA` è preservato come flag di compatibilità.
"""
from __future__ import annotations

import json
import os
from pathlib import Path

from app.config import settings
from app.rag.backends import BACKENDS, RetrieverBackend
from app.core.llm_client import LLMClient


def _embedding_fn_for(rag_embedding_model: str | None = None):
    """Restituisce una funzione di embedding (texts -> list[list[float]]).

    Priorità OpenAI (text-embedding-3-small), con fallback gestito dal backend
    NumPy che non richiede vector DB esterni.
    """
    # Usiamo un client OpenAI per gli embedding quando disponibile; in caso
    # contrario proviamo Gemini. Se nessuna chiave è presente, il backend
    # NumPy non potrà indicizzare e verrà segnalato all'utente.
    provider = "openai" if os.getenv("OPENAI_API_KEY") else (
        "gemini" if os.getenv("GEMINI_API_KEY") else "openai"
    )
    cli = LLMClient(provider=provider)
    model = rag_embedding_model or settings.embedding_model
    return lambda texts: cli.embed(texts, model=model)


class Retriever:
    """Retriever legato a un RAG specifico (con backend e documenti propri)."""

    def __init__(self, backend_name: str, persist_path: str,
                 embedding_model: str | None = None, collection_name: str = "kb"):
        self.backend_name = backend_name
        # USE_CHROMA preservato come flag informativo (True se backend chroma).
        self.USE_CHROMA = (backend_name == "chroma")
        self._emb_fn = _embedding_fn_for(embedding_model)

        if backend_name == "chroma":
            self.backend: RetrieverBackend = BACKENDS["chroma"](
                persist_path=persist_path, embedding_fn=self._emb_fn, collection_name=collection_name)
        elif backend_name == "faiss":
            self.backend = BACKENDS["faiss"](embedding_fn=self._emb_fn)
        elif backend_name == "qdrant":
            self.backend = BACKENDS["qdrant"](persist_path=persist_path)
            self.backend._embed_fn = self._emb_fn
        elif backend_name == "numpy":
            self.backend = BACKENDS["numpy"](embedding_fn=self._emb_fn)
        else:
            raise ValueError(f"Backend RAG sconosciuto: {backend_name}")

    def add(self, documents: list[str], ids: list[str] | None = None) -> None:
        self.backend.add(documents, ids=ids)

    def search_kb(self, query: str, k: int = 3) -> str:
        """Cerca nella Knowledge Base e restituisce una stringa JSON.

        Firma identica al notebook:
            def search_kb(query: str, k: int = 3) -> str: ...
            return json.dumps([...], ensure_ascii=False)
        """
        docs = self.backend.search(query, k=k)
        return json.dumps(docs, ensure_ascii=False)


# Cache di retriever per RAG id (evita di reindicizzare a ogni richiesta).
_retrievers: dict[int, Retriever] = {}


def get_retriever(rag_id: int, backend_name: str, persist_path: str,
                  embedding_model: str | None = None) -> Retriever:
    """Crea/recupera un retriever per un RAG, indicizzando i suoi documenti."""
    if rag_id in _retrievers:
        return _retrievers[rag_id]
    r = Retriever(backend_name, persist_path, embedding_model, collection_name=f"kb_{rag_id}")
    _retrievers[rag_id] = r
    return r


def reset_retriever(rag_id: int) -> None:
    _retrievers.pop(rag_id, None)


def rag_persist_path(rag_id: int, backend: str) -> str:
    """Calcola il path di persistenza per un RAG."""
    base = Path(settings.rag_persist_dir).parent / "rag_data" / backend / f"rag_{rag_id}"
    base.mkdir(parents=True, exist_ok=True)
    return str(base)
