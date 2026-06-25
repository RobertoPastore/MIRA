"""Provider Google Gemini.

Usa google-generativeai. Mappa tool-calls Gemini nel nostro formato.
Anche Gemini non offre embedding testuali pubblici stabili come OpenAI:
per il RAG preferiamo embedding OpenAI, con fallback NumPy.
"""
from __future__ import annotations

import os
import json
import google.generativeai as genai

from app.core.types import LLMResponse, ToolCall


def _build(api_key: str | None) -> genai.GenerativeModel:
    key = api_key or os.getenv("GEMINI_API_KEY")
    genai.configure(api_key=key)
    # Restituiamo il modulo configurato; il modello viene creato in chat().
    return None


def _convert_tools(tools: list[dict] | None) -> list[dict]:
    """Converte tool OpenAI-style in dichiarazioni Gemini."""
    if not tools:
        return []
    decls = []
    for t in tools:
        fn = t["function"]
        params = fn.get("parameters", {"type": "object", "properties": {}})
        decls.append({
            "name": fn["name"],
            "description": fn.get("description", ""),
            "parameters": params,
        })
    return decls


def _history_from_messages(messages: list[dict]) -> tuple[str, list[dict]]:
    """Converte i messaggi in storia Gemini (system separato)."""
    system = ""
    history: list[dict] = []
    for m in messages:
        role = m["role"]
        if role == "system":
            system += (m["content"] or "") + "\n"
        elif role == "tool":
            history.append({
                "role": "function",
                "parts": [{"text": m["content"] or ""}],
            })
        elif role == "assistant" and m.get("tool_calls"):
            parts: list[dict] = []
            if m.get("content"):
                parts.append({"text": m["content"]})
            for tc in m["tool_calls"]:
                parts.append({
                    "function_call": {
                        "name": tc["function"]["name"],
                        "args": json.loads(tc["function"]["arguments"] or "{}"),
                    }
                })
            history.append({"role": "model", "parts": parts})
        else:
            history.append({"role": "user" if role == "user" else "model",
                            "parts": [{"text": m["content"] or ""}]})
    return system.strip(), history


def chat(
    _cfg,
    model: str,
    messages: list[dict],
    tools: list[dict] | None = None,
    temperature: float = 0.7,
    max_tokens: int = 1024,
    effort: str = "",
) -> LLMResponse:
    """Esegue generateContent e normalizza in LLMResponse."""
    api_key = os.getenv("GEMINI_API_KEY")
    genai.configure(api_key=api_key)

    system, history = _history_from_messages(messages)
    gen_config = genai.GenerationConfig(
        temperature=temperature,
        max_output_tokens=max_tokens,
    )
    model_obj = genai.GenerativeModel(model_name=model, generation_config=gen_config,
                                       system_instruction=system or None,
                                       tools=_convert_tools(tools) or None)

    # L'ultima entry user è il prompt corrente; il resto è history.
    current = history.pop() if history and history[-1]["role"] == "user" else {"role": "user", "parts": [{"text": ""}]}
    chat_obj = model_obj.start_history(history=history)
    resp = chat_obj.send_message(current["parts"])

    content = ""
    tool_calls: list[ToolCall] = []
    for cand in getattr(resp, "candidates", []) or []:
        for part in cand.content.parts:
            if hasattr(part, "text") and part.text:
                content += part.text
            if hasattr(part, "function_call") and part.function_call:
                fc = part.function_call
                tool_calls.append(ToolCall(
                    id=getattr(fc, "id", f"call_{fc.name}"),
                    name=fc.name,
                    arguments=json.dumps(dict(fc.args or {}), ensure_ascii=False),
                ))

    return LLMResponse(content=content or None, tool_calls=tool_calls, raw=resp)


def embed(_cfg, model: str, texts: list[str]) -> list[list[float]]:
    """Embedding Gemini (modello text-embedding-004) se disponibile."""
    api_key = os.getenv("GEMINI_API_KEY")
    genai.configure(api_key=api_key)
    out = []
    for t in texts:
        em = genai.embed_content(model=model or "models/text-embedding-004", content=t,
                                  task_type="RETRIEVAL_DOCUMENT")
        out.append(em["embedding"])
    return out
