"""Skills da linguaggio naturale (richiesta.md: "possibilità di creare Skills
da linguaggio naturale").

L'utente descrive in NL cosa deve fare la skill; l'LLM produce:
- name (identificatore)
- description (per il modello)
- parameters (JSON Schema)

La skill salvata viene trattata come tool custom nel REGISTRY dell'agente.
"""
from __future__ import annotations

import json
import re
import os

from app.core.llm_client import LLMClient

SKILL_PROMPT = """Sei un generatore di skill. Dalla descrizione in linguaggio naturale produci UN oggetto JSON con:
- "name": identificatore corto in snake_case
- "description": descrizione dettagliata della skill (utile a un LLM per decidere quando usarla)
- "parameters": JSON Schema dei parametri in ingresso (type object con properties e required)

Rispondi SOLO con il JSON, nessun testo extra.
Descrizione utente: """


def generate_skill_from_nl(description: str, provider: str = "openai") -> dict:
    """Genera nome/descrizione/parametri a partire da una descrizione NL."""
    cli = LLMClient(provider=provider if os.getenv(f"{provider.upper()}_API_KEY") or provider == "ollama" else "openai")
    model = {
        "openai": "gpt-4o-mini", "anthropic": "claude-3-5-sonnet-latest",
        "gemini": "gemini-1.5-flash", "ollama": "llama3",
    }.get(provider, "gpt-4o-mini")
    resp = cli.chat(model=model, messages=[{"role": "user", "content": SKILL_PROMPT + description}])
    raw = resp.content or "{}"
    # Estrai il primo blocco JSON valido.
    m = re.search(r"\{.*\}", raw, re.S)
    if not m:
        return {"name": "skill", "description": description, "parameters": {"type": "object", "properties": {}}}
    try:
        return json.loads(m.group(0))
    except json.JSONDecodeError:
        return {"name": "skill", "description": description, "parameters": {"type": "object", "properties": {}}}
