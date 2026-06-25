"""Backend FAISS (vector DB in-process, production-ready per KB medie).

Mantiene la stessa interfaccia `search(query, k) -> list[str]`.
Gli embedding sono calcolati con la funzione condivisa.
"""
from __future__ import annotations

import numpy as np

from app.rag.backends.base import RetrieverBackend


class FAISSBackend(RetrieverBackend):
    name = "faiss"

    def __init__(self, dim: int | None = None):
        super().__init__()
        self._docs: list[str] = []
        self._ids: list[str] = []
        self._index = None
        self._dim = dim

    def add(self, documents: list[str], ids: list[str] | None = None) -> None:
        import faiss
        embs = np.array(self._embed(documents), dtype="float32")
        if self._dim is None:
            self._dim = embs.shape[1]
            self._index = faiss.IndexFlatIP(self._dim)
        # Normalizziamo per usare inner product ~= cosine similarity.
        faiss.normalize_L2(embs)
        self._index.add(embs)
        self._docs.extend(documents)
        self._ids.extend(ids or [f"d{i}" for i in range(len(self._docs), len(self._docs) + len(documents))])

    def search(self, query: str, k: int = 3) -> list[str]:
        import faiss
        if self._index is None or not self._docs:
            return []
        q = np.array(self._embed([query]), dtype="float32")
        faiss.normalize_L2(q)
        k = min(k, len(self._docs))
        _, idx = self._index.search(q, k)
        return [self._docs[i] for i in idx[0] if 0 <= i < len(self._docs)]
