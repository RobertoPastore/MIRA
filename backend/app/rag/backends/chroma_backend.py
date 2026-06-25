"""Backend ChromaDB (cella 3 del notebook, ramo `USE_CHROMA = True`).

Riproduce fedelmente:
    coll = chromadb.Client().get_or_create_collection("kb", embedding_function=ef)
    coll.add(documents=DOCS, ids=[f"d{i}" for i in range(len(DOCS))])
    res = coll.query(query_texts=[query], n_results=k)
    return json.dumps(res["documents"][0], ensure_ascii=False)

In piattaforma usiamo un client persistente su disco (production-ready) invece
di quello in-memory, ma l'interfaccia `search_kb` resta identica.
"""
from __future__ import annotations

import os
from typing import Callable

from app.rag.backends.base import RetrieverBackend


class ChromaBackend(RetrieverBackend):
    name = "chroma"

    def __init__(self, persist_path: str, embedding_fn: Callable | None = None,
                 collection_name: str = "kb"):
        super().__init__(embedding_fn=embedding_fn)
        import chromadb
        # Client persistente: i dati sopravvivono ai riavvii.
        self._client = chromadb.PersistentClient(path=persist_path)
        # Chroma accetta una embedding_function custom; qui usiamo la nostra
        # (basata sul provider LLM unificato) per coerenza tra backend.
        self._coll = self._client.get_or_create_collection(collection_name)

    def add(self, documents: list[str], ids: list[str] | None = None) -> None:
        ids = ids or [f"d{i}" for i in range(len(documents))]
        # Calcoliamo gli embedding con la funzione condivisa e li passiamo a Chroma.
        embeddings = self._embed(documents) if self._embed_fn else None
        self._coll.add(documents=documents, ids=ids, embeddings=embeddings)

    def search(self, query: str, k: int = 3) -> list[str]:
        # Se abbiamo una embedding_fn, calcoliamo la query embedding e usiamo
        # query_embeddings (più coerente col nostro provider).
        if self._embed_fn:
            q_emb = self._embed([query])[0]
            res = self._coll.query(query_embeddings=[q_emb], n_results=k)
        else:
            res = self._coll.query(query_texts=[query], n_results=k)
        return res["documents"][0]
