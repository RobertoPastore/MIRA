"""Agent loop (cella 7 del notebook).

Riproduce FEDELMENTE la funzione `agent()` del notebook, generalizzando il
client (LLMClient unificato invece di `OpenAI()`) e il system message
(usa le `instructions` dell'utente). Aggiunge guardrail dalla cella 9
(limite max_steps già presente, più timeout e traccia osservabile).
"""
from __future__ import annotations

import json
import time
from typing import Any

from app.core.llm_client import LLMClient
from app.agents.registry import build_registry


def _friendly_provider_error(provider: str, model: str, e: Exception) -> str:
    """Converte un errore del provider LLM in un messaggio utente leggibile.

    Copre i casi piu comuni: chiave mancante/invalida, modello inesistente,
    endpoint non raggiungibile (Ollama spento).
    """
    msg = str(e)
    key_name = {
        "openai": "OPENAI_API_KEY",
        "anthropic": "ANTHROPIC_API_KEY",
        "gemini": "GEMINI_API_KEY",
        "ollama": "OLLAMA_BASE_URL",
    }.get(provider, "API key")
    if "authentication" in msg.lower() or "401" in msg or "invalid_api_key" in msg \
       or "incorrect api key" in msg.lower() or "no api key" in msg.lower():
        return (f"Chiave API non valida o mancante per il provider '{provider}' "
                f"({key_name}). Apri Impostazioni e inserisci la chiave, "
                f"oppure cambia provider/modello nell'agente.")
    if "connection" in msg.lower() or "refused" in msg.lower() or "connect" in msg.lower() \
       or "timeout" in msg.lower():
        if provider == "ollama":
            return ("Impossibile contattare Ollama locale. Verifica che Ollama sia "
                    "in esecuzione (comando: ollama serve) e che OLLAMA_BASE_URL "
                    "sia corretto in Impostazioni.")
        return f"Impossibile contattare il provider '{provider}'. Controlla rete e chiave."
    if "model" in msg.lower() and ("not found" in msg.lower() or "does not exist" in msg.lower()):
        return f"Modello '{model}' non disponibile per il provider '{provider}'."
    return f"Errore provider ({provider}): {msg}"


def agent(task: str, agent_obj, db, max_steps: int = 6,
          temperature: float = 0.7, max_tokens: int = 1024, effort: str = "",
          on_step=None) -> dict:
    """Esegue un agente con tool use e retrieval agentico.

    Parametri:
    - task: richiesta iniziale dell'utente;
    - agent_obj: modello ORM Agent (configurazione);
    - db: sessione DB;
    - max_steps: limite massimo di iterazioni (guardrail cella 9);
    - temperature/max_tokens/effort: parametri modello;
    - on_step: callback opzionale (step_index, event_dict) per osservabilità.

    Restituisce:
    - dict con `answer`, `trace`, `images`.
    """
    # Costruisce REGISTRY e TOOLS per questo agente (cella 6).
    REGISTRY, TOOLS = build_registry(agent_obj, db)

    # Client LLM unificato (cella 1 generalizzata).
    cli = LLMClient(provider=agent_obj.model_provider)
    MODEL = agent_obj.model_name

    # La lista messages rappresenta lo stato conversazionale.
    system_prompt = agent_obj.instructions or "Sei un assistente AI utile. Hai a disposizione vari strumenti (tool) come la ricerca nella Knowledge Base o web. Usali sempre quando l'utente ti fa una domanda la cui risposta potrebbe trovarsi nei documenti forniti o se non conosci la risposta."
    
    if "search_kb" in REGISTRY:
        system_prompt += (
            "\n\nREGOLA TASSATIVA: Se per rispondere utilizzi le informazioni ottenute "
            "tramite il tool 'search_kb', devi SEMPRE includere un blocco 'Fonti' "
            "alla fine della tua risposta testuale. Cita esattamente il nome indicato "
            "nei risultati in [Fonte: ...]. Esempio:\n\nFonti:\n- file.pdf"
        )

    messages: list[dict] = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": task},
    ]

    trace: list[dict] = []
    images: list[str] = []

    # Agent loop.
    for s in range(max_steps):
        # Chiamata al modello con la lista dei tool disponibili.
        # Gestione graceful degli errori di provider (chiave mancante/invalida,
        # modello non disponibile, ecc.): restituiamo un errore leggibile invece
        # di un 500 opaco. Coerente con la cella 9 (osservabilita/limiti).
        try:
            m = cli.chat(
                model=MODEL, messages=messages, tools=TOOLS or None,
                temperature=temperature, max_tokens=max_tokens, effort=effort,
            )
        except Exception as e:
            msg = _friendly_provider_error(agent_obj.model_provider, agent_obj.model_name, e)
            trace.append({"step": s, "type": "error", "error": msg})
            return {"answer": msg, "trace": trace, "images": []}

        # Costruiamo il messaggio assistant in formato OpenAI-like per lo stato.
        assistant_msg: dict[str, Any] = {"role": "assistant", "content": m.content}
        if m.tool_calls:
            assistant_msg["tool_calls"] = [
                {"id": tc.id, "type": "function",
                 "function": {"name": tc.name, "arguments": tc.arguments}}
                for tc in m.tool_calls
            ]
        messages.append(assistant_msg)

        # Se non ci sono tool call, il modello ha prodotto la risposta finale.
        if not m.tool_calls:
            trace.append({"step": s, "type": "final", "content": m.content})
            if on_step:
                on_step(s, trace[-1])
            return {"answer": m.content, "trace": trace, "images": images}

        # Se ci sono tool call, Python li esegue uno per uno.
        for tc in m.tool_calls:
            # Log didattico: quale tool è stato scelto dal modello.
            log = {"step": s, "tool": tc.name, "arguments": tc.arguments}
            trace.append(log)
            if on_step:
                on_step(s, log)

            # Gli argomenti arrivano come stringa JSON; json.loads li converte.
            try:
                arguments = json.loads(tc.arguments) if tc.arguments else {}
            except json.JSONDecodeError:
                arguments = {}

            # Dispatcher: cerca la funzione nel REGISTRY e la invoca.
            fn = REGISTRY.get(tc.name)
            if fn is None:
                res = json.dumps({"error": f"Tool sconosciuto: {tc.name}"})
            else:
                try:
                    res = fn(**arguments)
                except Exception as e:
                    res = json.dumps({"error": f"{type(e).__name__}: {e}"})

            # Cattura immagini generate (image_gen restituisce un image_url).
            if tc.name == "generate_image":
                try:
                    parsed = json.loads(res)
                    if parsed.get("image_url"):
                        images.append(parsed["image_url"])
                except Exception:
                    pass

            # Aggiungiamo il risultato del tool come messaggio role='tool'.
            messages.append({
                "role": "tool",
                "tool_call_id": tc.id,
                "content": res,
            })

    # Condizione di sicurezza (cella 9): interrompiamo se superiamo max_steps.
    return {"answer": "Max steps.", "trace": trace, "images": images}
