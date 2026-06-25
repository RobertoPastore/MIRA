"""Tipi condivisi per il layer LLM.

Normalizziamo le risposte dei provider (OpenAI, Anthropic, Gemini) in un
unico `LLMResponse` con `content`, `tool_calls` e `images`, così l'agent
loop (cella 7 del notebook) resta identico a prescindere dal provider.
"""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class ToolCall:
    """Una chiamata a tool decisa dal modello.

    `arguments` è una stringa JSON, esattamente come nel notebook
    (`json.loads(tc.function.arguments)`).
    """
    id: str
    name: str
    arguments: str  # JSON string, come in OpenAI


@dataclass
class LLMResponse:
    """Risposta normalizzata del modello."""
    content: str | None = None
    tool_calls: list[ToolCall] = field(default_factory=list)
    images: list[bytes] = field(default_factory=list)  # immagini generate (image gen)
    raw: object | None = None  # oggetto originale per debug


# Messaggio in formato OpenAI-like (standard interno del loop).
# role: system | user | assistant | tool
Message = dict
