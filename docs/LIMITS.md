# Limiti dell'Agentic RAG (cella 9 del notebook)

L'Agentic RAG è potente ma introduce criticità. Misure adottate:

## Guardrail implementati
- **`max_steps`** nell'agent loop (`agents/loop.py`) → interruzione con
  `"Max steps."` (fedele al notebook).
- **Gestione errori tool**: tool mancante o in eccezione → observation di errore
  JSON, il loop continua invece di crashare.
- **`max_depth`** nel multi-agent (`multiagent.py`) → anti-ricorsione negli handoff.
- **Trace osservabile**: ogni step (tool, argomenti, final) è registrato e
  esposto (`/sandbox/runs`), coerente con "più libertà = più osservabilità".
- **Timeout MCP** (`MCP_TIMEOUT_SECONDS`) per connettori online.
- **Ownership**: ogni rotta verifica `user_id` → nessun accesso cross-user.

## Problemi aperti (dal notebook)
- Retriever può recuperare documenti non pertinenti → mitigato da `k` configurabile.
- Modello può formulare male la query → tracciato nel trace.
- KB obsoleta → responsabilità dell'utente (ricarica documenti).
- Tool sbagliato → descrizioni chiare (cella 6/10) aiutano il routing.
- Prompt injection da documento → non ancora mitigato (futura validazione input).

> Principio operativo: più libertà di azione diamo all'agente, più servono
> osservabilità, valutazione e guardrail. (cella 9)
