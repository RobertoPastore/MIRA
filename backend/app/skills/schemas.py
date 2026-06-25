"""Schema Pydantic per skills."""
from __future__ import annotations

from pydantic import BaseModel


class SkillGenerateIn(BaseModel):
    description: str
    provider: str = "openai"


class SkillOut(BaseModel):
    id: int
    name: str
    description: str
    parameters: dict
    natural_language_source: str
