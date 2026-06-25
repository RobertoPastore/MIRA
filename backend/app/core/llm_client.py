"""Client LLM unificato.

Punto singolo di accesso per tutti i provider (cella 1 del notebook:
`client = OpenAI(); MODEL = "gpt-4o-mini"`). Qui generalizziamo a:

- openai   -> client OpenAI
- ollama   -> client OpenAI con base_url locale (OpenAI-compatible)
- anthropic-> client Anthropic
- gemini   -> client Google Gemini

Tutti espongono la stessa firma `chat(...)` e restituiscono `LLMResponse`,
così l'agent loop (cella 7) resta identico.

Mappa delle capacità: image_gen / web_search sono disponibili solo per i
provider che li supportano davvero.
"""
from __future__ import annotations

import os
from typing import Any

from app.core.types import LLMResponse, ToolCall, Message

# I provider sono importati in modo lazy (dentro i metodi): l'app parte anche
# se non tutti gli SDK (anthropic, google-generativeai) sono installati. Ogni
# provider viene caricato solo quando effettivamente selezionato.

# Provider supportati e capacità dichiarate.
PROVIDERS = {
    "openai": {"image_gen": True, "web_search": False, "embeddings": True},
    "ollama": {"image_gen": False, "web_search": False, "embeddings": False},  # local
    "anthropic": {"image_gen": False, "web_search": False, "embeddings": False},
    "gemini": {"image_gen": True, "web_search": False, "embeddings": True},
}

# Modelli di default consigliati per provider.
DEFAULT_MODELS = {
    "openai": "gpt-4o-mini",
    "ollama": "llama3",
    "anthropic": "claude-3-5-sonnet-latest",
    "gemini": "gemini-1.5-flash",
}


class LLMClient:
    """Wrapper stateless che seleziona il provider corretto."""

    def __init__(self, provider: str = "openai"):
        if provider not in PROVIDERS:
            raise ValueError(f"Provider non supportato: {provider}")
        self.provider = provider
        self._client: Any = None

    def _ensure(self):
        """Istanzia il client sottostante in modo lazy (evita errori se la chiave manca)."""
        if self._client is not None:
            return self._client
        # Import lazy: carica solo il provider selezionato.
        if self.provider in ("openai", "ollama"):
            from app.core.providers import openai_provider
            base_url = os.getenv("OLLAMA_BASE_URL") if self.provider == "ollama" else None
            key = os.getenv("OPENAI_API_KEY") if self.provider == "openai" else os.getenv("OLLAMA_API_KEY", "ollama")
            self._client = openai_provider._build(base_url, key)
        elif self.provider == "anthropic":
            from app.core.providers import anthropic_provider
            self._client = anthropic_provider._build(None)
        elif self.provider == "gemini":
            from app.core.providers import gemini_provider
            gemini_provider._build(None)
            self._client = None  # Gemini non usa un client persistente
        return self._client

    def chat(self, model: str, messages: list[Message], tools: list[dict] | None = None,
             temperature: float = 0.7, max_tokens: int = 1024, effort: str = "") -> LLMResponse:
        """Chiamata unificata. Ricalca `client.chat.completions.create(...)` del notebook."""
        self._ensure()
        if self.provider in ("openai", "ollama"):
            from app.core.providers import openai_provider
            return openai_provider.chat(self._client, model, messages, tools, temperature, max_tokens, effort)
        if self.provider == "anthropic":
            from app.core.providers import anthropic_provider
            return anthropic_provider.chat(self._client, model, messages, tools, temperature, max_tokens, effort)
        if self.provider == "gemini":
            from app.core.providers import gemini_provider
            return gemini_provider.chat(self._client, model, messages, tools, temperature, max_tokens, effort)
        raise RuntimeError("Provider non inizializzato")

    def embed(self, texts: list[str], model: str | None = None) -> list[list[float]]:
        """Calcola embedding. Priorità: OpenAI; fallback sollevato -> gestito da RAG."""
        self._ensure()
        emb_model = model or os.getenv("EMBEDDING_MODEL", "text-embedding-3-small")
        if self.provider in ("openai", "ollama"):
            from app.core.providers import openai_provider
            return openai_provider.embed(self._client, emb_model, texts)
        if self.provider == "gemini":
            from app.core.providers import gemini_provider
            return gemini_provider.embed(self._client, emb_model, texts)
        if self.provider == "anthropic":
            # Anthropic non ha embedding: prova a usare OpenAI se configurato.
            if os.getenv("OPENAI_API_KEY"):
                from app.core.providers import openai_provider
                cli = openai_provider._build(None, None)
                return openai_provider.embed(cli, emb_model, texts)
            raise NotImplementedError("Nessun provider di embedding disponibile (serve OPENAI_API_KEY).")
        raise RuntimeError("Provider embedding non disponibile")

    def generate_image(self, prompt: str, model: str = "dall-e-3", size: str = "1024x1024") -> bytes:
        """Genera un'immagine se il provider lo supporta."""
        if not PROVIDERS[self.provider]["image_gen"]:
            raise RuntimeError(f"Il provider {self.provider} non supporta la generazione di immagini.")
        self._ensure()
        if self.provider == "gemini":
            # Gemini image gen via google-generativeai.
            import google.generativeai as genai
            genai.configure(api_key=os.getenv("GEMINI_API_KEY"))
            gm = genai.GenerativeModel(model or "gemini-2.0-flash-exp-image-generation")
            r = gm.generate_content(prompt)
            for cand in getattr(r, "candidates", []) or []:
                for part in cand.content.parts:
                    if hasattr(part, "inline_data") and part.inline_data:
                        return part.inline_data.data
            raise RuntimeError("Nessuna immagine da Gemini")
        # OpenAI path (dall-e)
        from app.core.providers import openai_provider
        return openai_provider.generate_image(self._client, model or "dall-e-3", prompt, size)


def supports(provider: str, capability: str) -> bool:
    """Restituisce True se il provider supporta la capacità (image_gen/web_search)."""
    return bool(PROVIDERS.get(provider, {}).get(capability, False))
