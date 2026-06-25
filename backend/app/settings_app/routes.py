"""Rotte settings: gestione chiavi API salvate nel file .env (richiesta:
"chiavi API caricabili in piattaforma ... salvate in un .env" dal backend).

Il backend legge/scrive il file .env alla root del progetto. Le chiavi non
vanno mai committate (gitignore le esclude).
"""
from __future__ import annotations

import os
from pathlib import Path

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.auth.deps import get_current_user
from app.config import ENV_FILE_PATH, get_env_keys

router = APIRouter(prefix="/settings", tags=["settings"])

# Chiavi gestibili da frontend (scrivibili nel .env).
MANAGED_KEYS = [
    "OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GEMINI_API_KEY",
    "OLLAMA_BASE_URL", "OLLAMA_API_KEY",
]


class KeysIn(BaseModel):
    """Chiavi API da salvare. Solo i campi presenti vengono aggiornati."""
    OPENAI_API_KEY: str | None = None
    ANTHROPIC_API_KEY: str | None = None
    GEMINI_API_KEY: str | None = None
    OLLAMA_BASE_URL: str | None = None
    OLLAMA_API_KEY: str | None = None


def _read_env_dict() -> dict[str, str]:
    out: dict[str, str] = {}
    if not ENV_FILE_PATH.exists():
        return out
    for line in ENV_FILE_PATH.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        out[k.strip()] = v
    return out


def _write_env_dict(d: dict[str, str]) -> None:
    # Preserva commenti/ordine del file esempio se esiste, altrimenti scrive plain.
    lines: list[str] = []
    if ENV_FILE_PATH.exists():
        existing = ENV_FILE_PATH.read_text(encoding="utf-8").splitlines()
        seen: set[str] = set()
        for line in existing:
            if "=" in line and not line.strip().startswith("#"):
                k = line.split("=", 1)[0].strip()
                if k in d:
                    lines.append(f"{k}={d[k]}")
                    seen.add(k)
                else:
                    lines.append(line)
            else:
                lines.append(line)
        # Aggiungi chiavi nuove non presenti.
        for k, v in d.items():
            if k not in seen:
                lines.append(f"{k}={v}")
    else:
        for k, v in d.items():
            lines.append(f"{k}={v}")
    ENV_FILE_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")
    # Aggiorna l'environment del processo corrente.
    for k, v in d.items():
        os.environ[k] = v


@router.get("/keys")
def get_keys(user=Depends(get_current_user)) -> dict:
    """Restituisce le chiavi API presenti (valori mascherati)."""
    return {"keys": get_env_keys(), "managed": MANAGED_KEYS}


@router.get("/keys/status")
def keys_status(user=Depends(get_current_user)) -> dict:
    """Stato di configurazione per provider (utile per badge nel frontend)."""
    keys = get_env_keys()
    ollama_url = os.getenv("OLLAMA_BASE_URL", "")
    return {
        "openai": {"configured": bool(keys.get("OPENAI_API_KEY"))},
        "anthropic": {"configured": bool(keys.get("ANTHROPIC_API_KEY"))},
        "gemini": {"configured": bool(keys.get("GEMINI_API_KEY"))},
        "ollama": {"configured": bool(ollama_url), "base_url": ollama_url},
    }


@router.post("/keys")
def update_keys(body: KeysIn, user=Depends(get_current_user)) -> dict:
    """Aggiorna le chiavi API nel file .env (solo i campi non null)."""
    current = _read_env_dict()
    changed: list[str] = []
    for k in MANAGED_KEYS:
        v = getattr(body, k, None)
        if v is not None:
            current[k] = v
            changed.append(k)
    _write_env_dict(current)
    return {"updated": changed, "keys": get_env_keys()}
