# Architettura

```
Frontend (React/Vite/TS)  ──HTTP/JWT──▶  FastAPI (backend/app/main.py)
                                            │
        ┌──────────────────────────────────┼──────────────────────────────────┐
        ▼                                  ▼                                  ▼
   Auth (JWT)                        DB MySQL                         Core LLM
   auth/jwt_utils.py                 db/models.py (ORM)              core/llm_client.py
   auth/routes.py                    db/__init__.py (engine)          core/providers/{openai,
   auth/deps.py (Bearer)                                              anthropic,gemini}_provider.py
        │                                  │                                  │
        ▼                                  ▼                                  ▼
   Agents                            RAG                               Tools
   agents/loop.py (agent())          rag/retriever.py (search_kb)      agents/tools/builtin/*
   agents/registry.py (REGISTRY/TOOLS)rag/backends/{chroma,faiss,     agents/tools/{custom,
   agents/multiagent.py                qdrant,numpy}                    image_gen,web_search}.py
        │                                  │                                  │
        ▼                                  ▼                                  ▼
   Sandbox                           Skills                            Connectors (MCP online)
   sandbox/routes.py                 skills/generator.py               connectors/mcp_client.py
                                     skills/routes.py                 connectors/routes.py
        │
        ▼
   Outputs (text/md/docx/pptx/image) + Settings (API keys → .env)
   outputs/renderer.py   settings_app/routes.py
```

## Flusso di una esecuzione agente (`POST /agents/{id}/run`)
1. `routes.py` carica l'`Agent` da MySQL (single-user, ownership check).
2. `agents/loop.py::agent()` costruisce `REGISTRY`+`TOOLS` via `registry.build_registry`:
   - registra `search_kb` (primo RAG dell'utente), `query_orders`, `search_code`,
     tool custom, `generate_image`/`web_search` (se abilitati e supportati),
     tool da connettori MCP online.
3. Crea `LLMClient(provider)` e lo stato `messages` (system=user instructions + user task).
4. Loop (cella 7): `cli.chat(...)` → se `tool_calls` esegue `REGISTRY[name](**args)`,
   appende `role:tool`, ripete; altrimenti ritorna la risposta.
5. `trace` e `images` salvati in `sandbox_runs` (storico) e restituiti.

## Principi
- **Fedeltà al notebook**: l'agent loop e i tool builtin sono 1:1 con le celle 5–7.
- **Lazy import**: i provider/chroma/faiss/qdrant/mcp/docx/pptx sono caricati solo
  quando servono → l'app parte con un subset di dipendenze.
- **Single-user**: tabelle con `user_id`, ownership check su ogni rotta.
- **Niente segreti in repo**: chiavi solo in `.env` (gitignored), gestite via frontend.
