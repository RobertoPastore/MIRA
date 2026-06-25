"""Rotte skills: genera da NL, elenca, elimina."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.auth.deps import get_current_user
from app.db import get_db
from app.db.models import User, Skill
from app.skills.generator import generate_skill_from_nl
from app.skills.schemas import SkillGenerateIn, SkillOut

router = APIRouter(prefix="/skills", tags=["skills"])


@router.post("/generate", response_model=SkillOut)
def generate_skill(body: SkillGenerateIn, db: Session = Depends(get_db),
                   user: User = Depends(get_current_user)) -> SkillOut:
    """Crea una skill da linguaggio naturale e la salva."""
    spec = generate_skill_from_nl(body.description, body.provider)
    s = Skill(
        user_id=user.id,
        name=spec.get("name", "skill"),
        description=spec.get("description", body.description),
        parameters=spec.get("parameters", {"type": "object", "properties": {}}),
        natural_language_source=body.description,
    )
    db.add(s)
    db.commit()
    db.refresh(s)
    return SkillOut(id=s.id, name=s.name, description=s.description or "",
                    parameters=s.parameters or {}, natural_language_source=s.natural_language_source or "")


@router.get("", response_model=list[SkillOut])
def list_skills(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[SkillOut]:
    ss = db.query(Skill).filter(Skill.user_id == user.id).all()
    return [SkillOut(id=s.id, name=s.name, description=s.description or "",
                     parameters=s.parameters or {}, natural_language_source=s.natural_language_source or "")
            for s in ss]


@router.delete("/{skill_id}")
def delete_skill(skill_id: int, db: Session = Depends(get_db),
                 user: User = Depends(get_current_user)) -> dict:
    s = db.get(Skill, skill_id)
    if not s or s.user_id != user.id:
        raise HTTPException(404, "Skill non trovata")
    db.delete(s)
    db.commit()
    return {"deleted": True}
