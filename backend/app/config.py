"""Configurazione applicativa.

Carica le variabili d'ambiente dal file .env (cella 1 del notebook:
`load_dotenv()` + `assert os.getenv("OPENAI_API_KEY")`). Qui generalizziamo
a quattro provider e a MySQL, mantenendo la stessa filosofia: nessuna chiave
hardcoded, tutto da environment.
"""
from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict

# Carica le variabili d'ambiente dal file .env (come nel notebook).
# Il percorso è la root del progetto (due livelli sopra questo file).
ROOT_DIR = Path(__file__).resolve().parents[2]
ENV_FILE = ROOT_DIR / ".env"
load_dotenv(ENV_FILE)


class Settings(BaseSettings):
    """Impostazioni globali lette da .env / environment."""

    model_config = SettingsConfigDict(env_file=str(ENV_FILE), extra="ignore")

    # MySQL
    mysql_host: str = "localhost"
    mysql_port: int = 3306
    mysql_user: str = "mira"
    mysql_password: str = "changeme"
    mysql_database: str = "mira"

    # JWT
    jwt_secret: str = "change-this-secret-in-production"
    jwt_alg: str = "HS256"
    jwt_expire_minutes: int = 10080

    # Avvio / CORS
    backend_host: str = "127.0.0.1"
    backend_port: int = 8000
    cors_origins: str = "http://localhost:5173"

    # RAG
    default_rag_backend: str = "chroma"
    rag_persist_dir: str = str(ROOT_DIR / "data" / "chroma")
    embedding_model: str = "text-embedding-3-small"

    # MCP
    mcp_timeout_seconds: int = 30

    @property
    def mysql_url(self) -> str:
        """URL di connessione MySQL per SQLAlchemy (driver PyMySQL)."""
        return (
            f"mysql+pymysql://{self.mysql_user}:{self.mysql_password}"
            f"@{self.mysql_host}:{self.mysql_port}/{self.mysql_database}?charset=utf8mb4"
        )

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()

# Percorso del file .env, esposto per il modulo settings (scrittura chiavi da frontend).
ENV_FILE_PATH = ENV_FILE
DATA_DIR = ROOT_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)


def get_env_keys() -> dict[str, str]:
    """Restituisce le chiavi API attualmente presenti in ambiente (valori mascherati)."""
    names = [
        "OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GEMINI_API_KEY",
        "OLLAMA_BASE_URL", "OLLAMA_API_KEY",
    ]
    out: dict[str, str] = {}
    for n in names:
        v = os.getenv(n, "")
        if v:
            # Maschera: mostra solo le ultime 4 cifre.
            out[n] = ("*" * max(0, len(v) - 4)) + v[-4:] if len(v) > 4 else "****"
        else:
            out[n] = ""
    return out
