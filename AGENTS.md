# MIRA — Workflow per opencode

## Comandi utili
- Backend: `uvicorn app.main:app --reload --host 127.0.0.1 --port 8000` (workdir: `backend/`)
- Frontend: `npm run dev` (workdir: `frontend/`) ; build: `npm run build`
- Typecheck FE: `npm run build` (tsc + vite)
- Install BE: `pip install -e .` (workdir: root, dopo attivazione venv)

## Stack
- Backend: Python 3.11+ / FastAPI / JWT (pyjwt+bcrypt) / MySQL (PyMySQL+SQLAlchemy).
- Frontend: React + Vite + TypeScript + Tailwind + shadcn/ui.
- LLM: OpenAI, Ollama (locale, OpenAI-compatible), Anthropic, Gemini — dietro `app/core/llm_client.py`.
- RAG: Chroma (default), FAISS, Qdrant local, fallback NumPy/cosine (fedele al notebook).
- Analisi Documento: `pdfplumber` (testo+posizioni) + `PyMuPDF/fitz` (rendering pagine PNG). Modulo `app/doc_analysis/`.

## Struttura obbligatoria (notebook)
Il notebook `03_agentic_rag_commentato.ipynb` è la struttura obbligatoria di riferimento.
La mappatura cella→codice è in `docs/NOTEBOOK_MAPPING.md`.
Nomi preservati nel codice: `DOCS`, `USE_CHROMA`, `_embed`, `_M`, `search_kb`, `query_orders`, `REGISTRY`, `TOOLS`, `agent()`.

## Regole
- Non committare chiavi. Le chiavi API si gestiscono via frontend (salvate in `.env` dal backend).
- Single-user: registrazione libera, poi login JWT.
- Commenta il codice in italiano (coerenza col notebook).
