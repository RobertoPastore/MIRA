"""Backend Qdrant in modalità local (embedded, nessun server esterno).

Production-ready e free: usa qdrant-client con path locale.
"""
from __future__ import annotations

import uuid

from app.rag.backends.base import RetrieverBackend


class QdrantBackend(RetrieverBackend):
    name = "qdrant"

    def __init__(self, persist_path: str, dim: int | None = None):
        super().__init__()
        from qdrant_client import QdrantClient
        from qdrant_client.http import models as qm
        self._qm = qm
        self._client = QdrantClient(path=persist_path)
        self._coll = "kb"
        self._dim = dim
        self._count = 0
        self._docs: dict[str, str] = {}

    def _ensure_collection(self, dim: int):
        if self._dim is None:
            self._dim = dim
            cols = self._client.get_collections().collections
            names = {c.name for c in cols}
            if self._coll not in names:
                self._client.create_collection(
                    self._coll,
                    vectors_config=self._qm.VectorParams(size=self._dim, distance=self._qm.Distance.COSINE),
                )

    def add(self, documents: list[str], ids: list[str] | None = None) -> None:
        embs = self._embed(documents)
        self._ensure_collection(len(embs[0]) if embs else 1536)
        points = []
        for i, (doc, emb) in enumerate(zip(documents, embs)):
            pid = ids[i] if ids else f"d{self._count + i}"
            uid = str(uuid.uuid5(uuid.NAMESPACE_DNS, pid))
            self._docs[uid] = doc
            points.append(self._qm.PointStruct(id=uid, vector=emb, payload={"text": doc, "pid": pid}))
        self._client.upsert(self._coll, points=points)
        self._count += len(documents)

    def search(self, query: str, k: int = 3) -> list[str]:
        if not self._docs:
            return []
        q_emb = self._embed([query])[0]
        res = self._client.search(self._coll, query_vector=q_emb, limit=k)
        return [hit.payload.get("text", "") for hit in res]
