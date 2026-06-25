"""Utility JWT e password hashing.

Usa PyJWT + bcrypt (come da requisiti). Il notebook usava `assert os.getenv(...)`
per la chiave OpenAI; qui il segreto JWT viene da configurazione.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
import jwt

from app.config import settings


def hash_password(plain: str) -> str:
    """Hash bcrypt di una password in chiaro."""
    return bcrypt.hashpw(plain.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    """Verifica una password contro l'hash bcrypt memorizzato."""
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(subject: str | int) -> str:
    """Crea un JWT firmato per l'utente identificato da `subject`."""
    now = datetime.now(timezone.utc)
    payload: dict[str, Any] = {
        "sub": str(subject),
        "iat": now,
        "exp": now + timedelta(minutes=settings.jwt_expire_minutes),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_alg)


def decode_access_token(token: str) -> dict[str, Any]:
    """Decodifica e verifica un JWT. Solleva jwt.PyJWTError se invalido."""
    return jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_alg])
