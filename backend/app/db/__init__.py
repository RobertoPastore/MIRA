"""Inizializzazione DB: motore + sessione SQLAlchemy su MySQL.

Single-user: esiste una tabella `users` ma la logica applicativa tratta
il primo utente registrato come utente corrente (piattaforma single-user).
"""
from __future__ import annotations

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base, Session

from app.config import settings

# create_engine con pool_pre_ping per gestire disconnessioni MySQL.
engine = create_engine(
    settings.mysql_url,
    pool_pre_ping=True,
    pool_recycle=3600,
    future=True,
)

SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
Base = declarative_base()


def init_db() -> None:
    """Crea tutte le tabelle se non esistono (chiamato allo startup di FastAPI)."""
    # Importa i modelli per registrarli su Base.metadata.
    from app.db import models  # noqa: F401
    Base.metadata.create_all(bind=engine)
    _migrate_add_columns()


def _migrate_add_columns() -> None:
    """Aggiunge colonne nuove a tabelle esistenti (MySQL non ricrea le tabelle
    con create_all se già presenti). Usa ALTER TABLE con try/except per ogni
    colonna, così è idempotente."""
    from sqlalchemy import text
    alterations = [
        "ALTER TABLE agents ADD COLUMN code_enabled BOOLEAN DEFAULT FALSE",
        "ALTER TABLE agents ADD COLUMN premium_search_enabled BOOLEAN DEFAULT FALSE",
        "ALTER TABLE agents ADD COLUMN rag_id INT NULL",
    ]
    with engine.connect() as conn:
        for stmt in alterations:
            try:
                conn.execute(text(stmt))
                conn.commit()
            except Exception:
                # Colonna già esistente o errore minore: ignora.
                pass


def get_db() -> Session:
    """Dipendenza FastAPI: fornisce una sessione DB per richiesta."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
