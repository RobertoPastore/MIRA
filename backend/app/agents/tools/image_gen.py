"""Tool generazione immagini (richiesta.md: "creazione di immagine").

Disponibile solo se il provider/modello lo supporta (mappa capacità in llm_client).
L'agente chiama `generate_image(prompt)` e ottiene un riferimento binario
salvato in `data/images/`; l'URL viene restituito come observation.
"""
from __future__ import annotations

import base64
import uuid
from pathlib import Path

from app.core.llm_client import LLMClient, supports
from app.config import DATA_DIR


def tool_generate_image(provider: str, model: str, prompt: str) -> str:
    """Genera un'immagine e la salva su disco; restituisce JSON con path/URL.

    Usa il client LLM unificato, che smista su OpenAI (dall-e-3) o Gemini.
    """
    if not supports(provider, "image_gen"):
        import json
        return json.dumps({"error": f"Il provider {provider} non supporta image gen."})
    cli = LLMClient(provider=provider)
    data = cli.generate_image(prompt, model=model or "dall-e-3")
    img_dir = DATA_DIR / "images"
    img_dir.mkdir(parents=True, exist_ok=True)
    fname = f"{uuid.uuid4().hex}.png"
    (img_dir / fname).write_bytes(data)
    import json
    return json.dumps({"image_url": f"/static/images/{fname}", "prompt": prompt})


def image_gen_descriptor() -> dict:
    return {
        "type": "function",
        "function": {
            "name": "generate_image",
            "description": "Genera un'immagine da un prompt testuale (se il modello lo supporta).",
            "parameters": {
                "type": "object",
                "properties": {"prompt": {"type": "string", "description": "Descrizione dell'immagine da generare."}},
                "required": ["prompt"],
            },
        },
    }
