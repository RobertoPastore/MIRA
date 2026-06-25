"""Backends package."""
from app.rag.backends.base import RetrieverBackend
from app.rag.backends.chroma_backend import ChromaBackend
from app.rag.backends.faiss_backend import FAISSBackend
from app.rag.backends.qdrant_backend import QdrantBackend
from app.rag.backends.numpy_backend import NumpyBackend

# Mappa backend selezionabili in piattaforma.
BACKENDS = {
    "chroma": ChromaBackend,
    "faiss": FAISSBackend,
    "qdrant": QdrantBackend,
    "numpy": NumpyBackend,
}
