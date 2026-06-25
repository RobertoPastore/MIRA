# RAG — Retrieval Augmented Generation

Riproduce le celle 2–3 del notebook, generalizzando a RAG multipli con backend
vettoriale **scegliibile in piattaforma**.

## Backend disponibili
| Backend | Classe | Dipendenza | Note |
|---|---|---|---|
| `chroma` (default) | `ChromaBackend` | `chromadb` | PersistentClient su disco (production-ready). |
| `faiss` | `FAISSBackend` | `faiss-cpu`, `numpy` | IndexFlatIP + L2 normalize (cosine). |
| `qdrant` | `QdrantBackend` | `qdrant-client` | Modalità `path=` (embedded, no server). |
| `numpy` | `NumpyBackend` | `numpy` | **Fallback fedele al notebook**: `_M`, `_embed`, cosine `_M @ q / (norm*M*norm q + 1e-9)`. |

## API
- `GET /rags/backends` — elenco backend selezionabili.
- `POST /rags` — crea RAG con `name`, `backend`, `embedding_model`.
- `GET /rags` — elenco.
- `POST /rags/{id}/documents` — carica/indicizza un documento.
- `POST /rags/{id}/search` — `search_kb(query, k)` → `{ documents: [...] }`.

## Embedding
Priorità: OpenAI (`text-embedding-3-small`) → Gemini (`text-embedding-004`).
Anthropic non fornisce embedding: si ricade su OpenAI se `OPENAI_API_KEY` è
impostata. Il backend NumPy non richiede vector DB esterni (didattico).

## Come viene usato dall'agente
In `agents/registry.build_registry`, il primo RAG dell'utente viene collegato
come tool `search_kb` (descrittore identico alla cella 6 del notebook). L'agente
decide autonomamente quando chiamarlo (Agentic RAG).
