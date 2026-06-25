"""Backend NumPy + cosine similarity (cella 3 del notebook, ramo fallback).

Riproduce FEDELMENTE il fallback didattico del notebook:

    USE_CHROMA = False
    import numpy as np
    def _embed(texts):
        r = client.embeddings.create(model="text-embedding-3-small", input=texts)
        return np.array([d.embedding for d in r.data])
    _M = _embed(DOCS)
    def search_kb(query, k=3):
        q = _embed([query])[0]
        sims = _M @ q / (np.linalg.norm(_M, axis=1) * np.linalg.norm(q) + 1e-9)
        idx = sims.argsort()[::-1][:k]
        return [DOCS[i] for i in idx]

Qui `_M` ed `_embed` sono preservati come nomi, generalizzati a un backend
riusabile che non richiede installazione di Chroma/FAISS/Qdrant.
"""
from __future__ import annotations

import numpy as np

from app.rag.backends.base import RetrieverBackend


class NumpyBackend(RetrieverBackend):
    name = "numpy"

    def __init__(self, embedding_fn=None):
        super().__init__(embedding_fn=embedding_fn)
        self._docs: list[str] = []
        # _M: matrice degli embedding dei documenti (come nel notebook).
        self._M: np.ndarray | None = None

    def _embed(self, texts: list[str]) -> np.ndarray:
        """Calcola gli embedding come matrice NumPy (riga per testo).

        Ricalca `_embed()` del notebook:
            return np.array([d.embedding for d in r.data])
        """
        embs = self._embed_fn(texts) if self._embed_fn else []
        return np.array(embs, dtype="float32")

    def add(self, documents: list[str], ids: list[str] | None = None) -> None:
        start = len(self._docs)
        self._docs.extend(documents)
        new_M = self._embed(documents)
        if self._M is None:
            self._M = new_M
        else:
            self._M = np.vstack([self._M, new_M])

    def search(self, query: str, k: int = 3) -> list[str]:
        if self._M is None or not self._docs:
            return []
        # Embedding della query.
        q = self._embed([query])[0]
        # Similarità coseno: sim(q,d) = (q · d) / (||q|| ||d||)
        # _M @ q calcola il prodotto scalare tra ogni documento e la query.
        sims = self._M @ q / (
            np.linalg.norm(self._M, axis=1) * np.linalg.norm(q) + 1e-9
        )
        # Ordiniamo gli indici dal documento più simile al meno simile.
        idx = sims.argsort()[::-1][:k]
        return [self._docs[i] for i in idx]
