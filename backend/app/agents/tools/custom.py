"""Funzioni personalizzate dell'utente (richiesta.md: "funzioni personalizzate").

L'utente definisce: nome, descrizione, obbligo di seguire lo schema
(a scelta dell'utente), parametri (JSON). Quando l'agente richiama il tool,
il backend non ha un'implementazione Python reale: restituisce un echo
strutturato (MVP) oppure, se l'utente fornisce uno snippet Python, lo esegue
nella sandbox. Di default: echo dei parametri validati contro il JSON Schema.
"""
from __future__ import annotations

import json
from typing import Any


def run_custom_tool(name: str, description: str, parameters_schema: dict,
                    arguments: dict, strict: bool = False) -> str:
    """Esegue un tool personalizzato dell'utente.

    In MVP: restituisce un echo strutturato (il tool è 'simulato'). Se
    `strict=True`, valida gli argomenti contro il JSON Schema dei parametri.
    """
    if strict:
        # Validazione minimale: controlla i campi required.
        required = (parameters_schema or {}).get("required", [])
        missing = [r for r in required if r not in arguments]
        if missing:
            return json.dumps({"error": f"Parametri mancanti: {missing}"}, ensure_ascii=False)
    return json.dumps({
        "tool": name,
        "description": description,
        "arguments": arguments,
        "simulated": True,
    }, ensure_ascii=False)


def custom_tool_descriptor(name: str, description: str, parameters: dict) -> dict:
    """Costruisce il descrittore in stile TOOLS del notebook per un tool custom."""
    return {
        "type": "function",
        "function": {
            "name": name,
            "description": description,
            "parameters": parameters or {"type": "object", "properties": {}},
        },
    }
