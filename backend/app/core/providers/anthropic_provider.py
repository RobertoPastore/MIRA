"""Provider Anthropic (Claudio).

Anthropic ha un API message distinta e un formato tool-use proprio.
Adattiamo in/out al nostro `LLMResponse`/`ToolCall` e ai messaggi OpenAI-like
usati dal loop. Inoltre Anthropic non offre embedding: per il RAG usiamo
embedding OpenAI se disponibili, altrimenti fallback locale (hash-based).
"""
from __future__ import annotations

import os
import json
from anthropic import Anthropic

from app.core.types import LLMResponse, ToolCall


def _build(api_key: str | None) -> Anthropic:
    return Anthropic(api_key=api_key or os.getenv("ANTHROPIC_API_KEY"))


def _split_messages(messages: list[dict]) -> tuple[str, list[dict]]:
    """Separa il system message (Anthropic lo passa a parte) dal resto."""
    system = ""
    convo: list[dict] = []
    for m in messages:
        if m["role"] == "system":
            system += (m["content"] or "") + "\n"
        elif m["role"] == "tool":
            # Anthropic restituisce i risultati tool come user message con tool_result.
            convo.append({
                "role": "user",
                "content": [{
                    "type": "tool_result",
                    "tool_use_id": m.get("tool_call_id", ""),
                    "content": m["content"] or "",
                }],
            })
        else:
            # assistant con tool_calls -> content blocks tool_use
            if m["role"] == "assistant" and m.get("tool_calls"):
                blocks: list[dict] = []
                if m.get("content"):
                    blocks.append({"type": "text", "text": m["content"]})
                for tc in m["tool_calls"]:
                    blocks.append({
                        "type": "tool_use",
                        "id": tc["id"],
                        "name": tc["function"]["name"],
                        "input": json.loads(tc["function"]["arguments"] or "{}"),
                    })
                convo.append({"role": "assistant", "content": blocks})
            else:
                convo.append({"role": m["role"], "content": m["content"] or ""})
    return system.strip(), convo


def _convert_tools(tools: list[dict] | None) -> list[dict]:
    """Converte tool OpenAI-style in formato Anthropic."""
    if not tools:
        return []
    out = []
    for t in tools:
        fn = t["function"]
        out.append({
            "name": fn["name"],
            "description": fn.get("description", ""),
            "input_schema": fn.get("parameters", {"type": "object", "properties": {}}),
        })
    return out


def chat(
    client: Anthropic,
    model: str,
    messages: list[dict],
    tools: list[dict] | None = None,
    temperature: float = 0.7,
    max_tokens: int = 1024,
    effort: str = "",
) -> LLMResponse:
    """Chiata messages.create e normalizza in LLMResponse."""
    system, convo = _split_messages(messages)
    kwargs: dict = {
        "model": model,
        "messages": convo,
        "max_tokens": max_tokens,
        "temperature": temperature,
    }
    if system:
        kwargs["system"] = system
    if tools:
        kwargs["tools"] = _convert_tools(tools)

    resp = client.messages.create(**kwargs)

    content = ""
    tool_calls: list[ToolCall] = []
    for block in resp.content:
        if block.type == "text":
            content += block.text
        elif block.type == "tool_use":
            tool_calls.append(ToolCall(
                id=block.id,
                name=block.name,
                arguments=json.dumps(block.input, ensure_ascii=False),
            ))

    return LLMResponse(content=content or None, tool_calls=tool_calls, raw=resp)


def embed(client: Anthropic, model: str, texts: list[str]) -> list[list[float]]:
    """Anthropic non offre embedding: solleva un'eccezione gestita dal caller."""
    raise NotImplementedError("Anthropic non fornisce endpoint embedding; usa OpenAI o fallback NumPy.")
