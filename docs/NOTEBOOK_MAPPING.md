# Mappatura notebook → codice

Il notebook `03_agentic_rag_commentato.ipynb` è la **struttura obbligatoria** di
riferimento. Questa tabella mostra dove ogni cella è stata implementata nel
codice, con i nomi preservati (`DOCS`, `USE_CHROMA`, `_embed`, `_M`,
`search_kb`, `query_orders`, `REGISTRY`, `TOOLS`, `agent()`).

| Cella | Notebook | Codice | Note |
|---|---|---|---|
| 1 — Setup | `load_dotenv()`; `assert os.getenv("OPENAI_API_KEY")`; `client = OpenAI()`; `MODEL = "gpt-4o-mini"` | `backend/app/config.py` (load_dotenv + Settings); `backend/app/core/llm_client.py` (`LLMClient`, generalizzato a 4 provider); `backend/app/core/providers/openai_provider.py` (`_build`, `chat`, `embed`) | L'assert diventa caricamento chiavi via frontend→`.env`. `MODEL` è `agent.model_name`. |
| 2 — Knowledge Base | `DOCS = [ ... 6 policy ... ]` | `backend/app/rag/knowledge_base.py` (`DOCS`, `CODE_DOCS`) | Lista default preservata; in piattaforma l'utente crea RAG con i propri documenti. |
| 3 — Indicizzazione vettoriale | `USE_CHROMA`; `import chromadb`; `coll = ...get_or_create_collection("kb", ef)`; `coll.add(DOCS, ids=...)`; `search_kb(query,k)` (Chroma); fallback `USE_CHROMA=False`; `import numpy as np`; `_embed(texts)`; `_M = _embed(DOCS)`; cosine `_M @ q / (norm*M * norm q + 1e-9)`; `search_kb` NumPy | `backend/app/rag/retriever.py` (`Retriever`, `USE_CHROMA`, `search_kb` → JSON); `backends/chroma_backend.py` (ramo Chroma); `backends/numpy_backend.py` (fallback **fedele**: `_embed`, `_M`, formula cosine identica); `backends/faiss_backend.py`; `backends/qdrant_backend.py` | Aggiunte FAISS e Qdrant come backend selezionabili; NumPy è il fallback didattico 1:1. |
| 4 — Retriever come tool | concetto: `search_kb` diventa tool | `backend/app/agents/registry.py` (`build_registry` registra `search_kb`) | |
| 5 — DB operativo simulato | `sqlite3.connect(":memory:")`; `CREATE TABLE orders`; `INSERT (1,"pending",80),(2,"shipped",2),(3,"pending",10)`; `query_orders(status)` → JSON | `backend/app/agents/tools/builtin/query_orders.py` (`_db`, `query_orders`, `QUERY_ORDERS_TOOL`) | **Fedele**: stesso SQLite in-memory, stessi dati, stessa query parametrica. Distinto dal MySQL applicativo. |
| 6 — Registry dei tool | `REGISTRY = {"search_kb": ..., "query_orders": ...}`; `TOOLS = [ ... descrittori ... ]` | `backend/app/agents/registry.py` (`build_registry` → `(REGISTRY, TOOLS)`) | Generalizzato: builtin + custom + image_gen + web_search + MCP. Nomi `REGISTRY`/`TOOLS` preservati. |
| 7 — Agent loop | `def agent(task, max_steps=6): messages=[system,user]; for s: m=client.chat.completions.create(...); if not m.tool_calls: return m.content; for tc: json.loads(args); REGISTRY[name](**args); messages.append({role:"tool",...})`; `"Max steps."` | `backend/app/agents/loop.py` (`agent()`) | **Fedele**: stesso loop, stesso dispatcher, stesso `Max steps.`. Generalizza client (`LLMClient`) e system prompt (`instructions`). Aggiunge trace osservabile. |
| 8 — Multi-hop emergente | markdown (query_orders → search_kb → risposta) | `backend/app/agents/multiagent.py` + esempio in `docs/AGENTS.md` | Il multi-hop emerge dal loop; qui esteso a multi-agent handoff. |
| 9 — Limiti dell'Agentic RAG | markdown (guardrail, osservabilità) | `docs/LIMITS.md` + guardrail in `loop.py` (`max_steps`, gestione errori tool, trace) | |
| 10 — Esercizio `search_code` | stub `CODE_DOCS`, `search_code(query,k)`, `REGISTRY["search_code"]`, `TOOLS.append(...)` | `backend/app/agents/tools/builtin/search_code.py` (`CODE_DOCS`, `search_code`, `_M_code`, `SEARCH_CODE_TOOL`) + registrazione in `registry.py` | **Implementato** (non più stub): cosine su `CODE_DOCS`, routing tra indidi. |
| 11 — Takeaway | markdown | `docs/NOTEBOOK_MAPPING.md` + `docs/ARCHITECTURE.md` | |

## Nomi preservati (verifica rapida)
- `DOCS` → `app/rag/knowledge_base.py`
- `USE_CHROMA` → `app/rag/retriever.py` (flag informativo)
- `_embed` → `app/rag/backends/numpy_backend.py` (+ `search_code.py`)
- `_M` → `app/rag/backends/numpy_backend.py` (`_M`), `search_code.py` (`_M_code`)
- `search_kb` → `app/rag/retriever.py` (`Retriever.search_kb`)
- `query_orders` → `app/agents/tools/builtin/query_orders.py`
- `REGISTRY`, `TOOLS` → `app/agents/registry.py` (`build_registry`)
- `agent` → `app/agents/loop.py` (`agent`)
