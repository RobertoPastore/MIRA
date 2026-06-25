"""Entrypoint FastAPI: monta tutti i router, CORS, startup DB, static files."""
from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import settings, DATA_DIR

app = FastAPI(title="MIRA", version="0.1.0",
              description="Piattaforma creatore di agenti (Agentic RAG).")

# CORS: permette al frontend Vite di chiamare il backend.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def _startup() -> None:
    """Inizializza il database MySQL (crea tabelle se assenti)."""
    from app.db import init_db
    try:
        init_db()
    except Exception as e:
        # Non bloccare l'avvio: logga. Le rotte DB restituiranno errore 500.
        print(f"[startup] init_db non riuscito: {e}")


# Static files per le immagini generate e i file caricati nei RAG.
img_dir = DATA_DIR / "images"
img_dir.mkdir(parents=True, exist_ok=True)
app.mount("/static/images", StaticFiles(directory=str(img_dir)), name="images")

upload_dir = DATA_DIR / "uploads"
upload_dir.mkdir(parents=True, exist_ok=True)
app.mount("/static/uploads", StaticFiles(directory=str(upload_dir)), name="uploads")


# Router applicativi.
from app.auth.routes import router as auth_router
from app.agents.routes import router as agents_router
from app.rag.routes import router as rag_router
from app.connectors.routes import router as connectors_router
from app.skills.routes import router as skills_router
from app.sandbox.routes import router as sandbox_router
from app.outputs.routes import router as outputs_router
from app.settings_app.routes import router as settings_router
from app.doc_analysis.routes import router as doc_analysis_router

app.include_router(auth_router)
app.include_router(agents_router)
app.include_router(rag_router)
app.include_router(connectors_router)
app.include_router(skills_router)
app.include_router(sandbox_router)
app.include_router(outputs_router)
app.include_router(settings_router)
app.include_router(doc_analysis_router)


@app.get("/", tags=["health"])
def health() -> dict:
    return {"status": "ok", "app": "mira", "version": "0.1.0"}
