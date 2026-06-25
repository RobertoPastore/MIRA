"""Provider OpenAI + Ollama (OpenAI-compatible).

Ollama espone un endpoint compatibile con le API OpenAI, quindi riusiamo lo
stesso client cambiando `base_url` e `api_key`. Questo rispecchia la cella 1
del notebook: `from openai import OpenAI; client = OpenAI()`.
"""
from __future__ import annotations

import os
import json
from openai import OpenAI

from app.core.types import LLMResponse, ToolCall


def _build(base_url: str | None, api_key: str | None) -> OpenAI:
    """Costruisce un client OpenAI (o Ollama via base_url)."""
    key = api_key or os.getenv("OPENAI_API_KEY") or os.getenv("OLLAMA_API_KEY") or "ollama"
    return OpenAI(base_url=base_url, api_key=key) if base_url else OpenAI(api_key=key)


def _supports_reasoning_effort(model: str) -> bool:
    """Restituisce True se il modello supporta `reasoning_effort`.

    Solo i modelli di reasoning OpenAI (o1, o3, o4 e varianti) accettano
    questo parametro. Passarlo a gpt-4o-mini, gpt-4o, ecc. causa errore 400.
    """
    m = (model or "").lower()
    # Famiglia o1 (o1, o1-mini, o1-preview) e o3/o4 (o3, o3-mini, o4-mini, ...).
    return m.startswith("o1") or m.startswith("o3") or m.startswith("o4")


def chat(
    client: OpenAI,
    model: str,
    messages: list[dict],
    tools: list[dict] | None = None,
    temperature: float = 0.7,
    max_tokens: int = 1024,
    effort: str = "",
) -> LLMResponse:
    """Chiata chat.completions.create e normalizza in LLMResponse.

    Fedele al notebook: `client.chat.completions.create(model=MODEL, messages=..., tools=TOOLS)`.
    """
    kwargs: dict = {
        "model": model,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    if tools:
        kwargs["tools"] = tools
    # effort (reasoning_effort) è supportato solo da alcuni modelli OpenAI
    # (famiglia o1/o3). Passarlo a modelli normali (gpt-4o-mini, ecc.) causa
    # errore 400 "Unrecognized request argument". Lo inviamo solo per i modelli
    # che lo supportano, identificati per nome.
    if effort and _supports_reasoning_effort(model):
        kwargs["reasoning_effort"] = effort

    try:
        resp = client.chat.completions.create(**kwargs)
    except Exception as e:
        # Se il modello rifiuta reasoning_effort nonostante il check (es. nuovo
        # modello non in lista), ritenta senza quel parametro.
        msg = str(e)
        if "reasoning_effort" in msg and "reasoning_effort" in kwargs:
            kwargs.pop("reasoning_effort")
            resp = client.chat.completions.create(**kwargs)
        else:
            raise
    msg = resp.choices[0].message

    tool_calls: list[ToolCall] = []
    if msg.tool_calls:
        for tc in msg.tool_calls:
            tool_calls.append(ToolCall(
                id=tc.id,
                name=tc.function.name,
                arguments=tc.function.arguments or "{}",
            ))

    return LLMResponse(content=msg.content, tool_calls=tool_calls, raw=resp)


def embed(client: OpenAI, model: str, texts: list[str]) -> list[list[float]]:
    """Calcola embedding con OpenAI (usato dal fallback NumPy e da FAISS).

    Ricalca `_embed()` del notebook:
        r = client.embeddings.create(model=..., input=texts)
        return [d.embedding for d in r.data]
    """
    r = client.embeddings.create(model=model, input=texts)
    return [d.embedding for d in r.data]


def generate_image(client: OpenAI, model: str, prompt: str, size: str = "1024x1024") -> bytes:
    """Generazione immagine (se il provider/modello lo supporta)."""
    r = client.images.generate(model=model, prompt=prompt, size=size, n=1)
    # DALL-E restituisce URL o b64; chiediamo b64_json per robustezza.
    if r.data and r.data[0].b64_json:
        import base64
        return base64.b64decode(r.data[0].b64_json)
    if r.data and r.data[0].url:
        import httpx
        return httpx.get(r.data[0].url).content
    raise RuntimeError("Nessuna immagine restituita dal modello")
