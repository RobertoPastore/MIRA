"""Esercizio `search_code` (cella 10 del notebook) implementato.

La cella 10 lasciava uno stub da completare. Qui lo implementiamo usando la
stessa logica di embedding/cosine del fallback NumPy, applicata a `CODE_DOCS`.
Questo dimostra il routing tra indici: l'agente sceglie `search_kb` (policy)
oppure `search_code` (snippet tecnici) in base alla descrizione del tool.
"""
from __future__ import annotations

import json
import numpy as np

from app.rag.knowledge_base import CODE_DOCS
from app.core.llm_client import LLMClient
import os

# Indicizzazione lazy degli embedding di CODE_DOCS (come _M nel notebook).
_M_code: np.ndarray | None = None
_embed_client = None


def _embed(texts: list[str]) -> np.ndarray:
    """Embedding per CODE_DOCS (riuso del client LLM unificato)."""
    global _embed_client
    if _embed_client is None:
        provider = "openai" if os.getenv("OPENAI_API_KEY") else "gemini"
        _embed_client = LLMClient(provider=provider)
    import os as _os
    model = _os.getenv("EMBEDDING_MODEL", "text-embedding-3-small")
    return np.array(_embed_client.embed(texts, model=model), dtype="float32")


def _ensure_index():
    global _M_code
    if _M_code is None:
        _M_code = _embed(CODE_DOCS)


def search_code(query: str, k: int = 3) -> str:
    """Cerca snippet tecnici o comandi.

    Implementa cosine similarity su CODE_DOCS, replicando `search_kb` del
    fallback NumPy ma su un indice diverso (routing tra indici).
    """
    _ensure_index()
    q = _embed([query])[0]
    sims = _M_code @ q / (np.linalg.norm(_M_code, axis=1) * np.linalg.norm(q) + 1e-9)
    idx = sims.argsort()[::-1][:k]
    return json.dumps([CODE_DOCS[i] for i in idx], ensure_ascii=False)


# Descrizione del tool per il modello (dalla cella 10).
SEARCH_CODE_TOOL = {
    "type": "function",
    "function": {
        "name": "search_code",
        "description": (
            "Cerca snippet tecnici, comandi terminale, esempi di codice "
            "e procedure operative per sviluppatori."
        ),
        "parameters": {
            "type": "object",
            "properties": {"query": {"type": "string"}},
            "required": ["query"],
        },
    },
}
