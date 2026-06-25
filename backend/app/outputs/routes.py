"""Rotte output: renderizza una risposta nel formato richiesto."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import io

from app.auth.deps import get_current_user
from app.db.models import User
from app.outputs.renderer import render

router = APIRouter(prefix="/outputs", tags=["outputs"])


class RenderIn(BaseModel):
    content: str = ""
    format: str = "text"  # text | md | docx | pptx | image
    provider: str = "openai"
    model: str = "dall-e-3"
    image_prompt: str | None = None


@router.post("/render")
def render_output(body: RenderIn, user: User = Depends(get_current_user)):
    """Renderizza e restituisce il file binario."""
    try:
        data, mime, fname = render(body.content, body.format, body.provider, body.model, body.image_prompt)
    except Exception as e:
        raise HTTPException(400, str(e))
    return StreamingResponse(io.BytesIO(data), media_type=mime,
                             headers={"Content-Disposition": f'attachment; filename="{fname}"'})
