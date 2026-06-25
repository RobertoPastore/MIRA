"""Rotte di autenticazione: register, login, me."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth.jwt_utils import create_access_token, hash_password, verify_password
from app.auth.deps import get_current_user
from app.auth.schemas import RegisterIn, LoginIn, TokenOut, UserOut
from app.db import get_db
from app.db.models import User

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
def register(body: RegisterIn, db: Session = Depends(get_db)) -> TokenOut:
    """Registrazione libera (single-user: il primo utente è anche l'unico necessario)."""
    if db.query(User).filter(User.username == body.username).first():
        raise HTTPException(status_code=400, detail="Username già esistente")
    if db.query(User).filter(User.email == body.email).first():
        raise HTTPException(status_code=400, detail="Email già registrata")

    user = User(
        username=body.username,
        email=body.email,
        password_hash=hash_password(body.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id)
    return TokenOut(access_token=token, user=UserOut(id=user.id, username=user.username, email=user.email))


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, db: Session = Depends(get_db)) -> TokenOut:
    """Login con username + password -> JWT."""
    user = db.query(User).filter(User.username == body.username).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Credenziali non valide")

    token = create_access_token(user.id)
    return TokenOut(access_token=token, user=UserOut(id=user.id, username=user.username, email=user.email))


@router.get("/me", response_model=UserOut)
def me(current: User = Depends(get_current_user)) -> UserOut:
    """Restituisce il profilo dell'utente autenticato."""
    return UserOut(id=current.id, username=current.username, email=current.email)
