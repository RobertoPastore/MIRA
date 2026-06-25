# MIRA

**MIRA** è una piattaforma **creatore di agenti** (Agentic RAG) con backend
Python/FastAPI e frontend React/Vite/TS.

L'intero progetto nasce dal notebook `03_agentic_rag_commentato.ipynb`: un
**codice basilare** di circa 100 righe che implementa un agente con tool use e
RAG agentico. Da lì abbiamo costruito una piattaforma completa con auth,
database, multi-provider, vector DB selezionabili, MCP, skills, multi-agent,
output multi-formato e analisi documenti.

Questo README mostra prima **il codice di partenza** (facile, didattico), poi
**come ogni pezzo è diventato una funzione avanzata** della piattaforma.

---

## Il codice basilare (da cui siamo partiti)

È lo stesso scheletro del notebook `03_agentic_rag_commentato.ipynb`: setup,
`DOCS`, `search_kb` (Chroma + fallback NumPy), `query_orders`, `REGISTRY` +
`TOOLS`, `agent()`. Niente FastAPI, niente DB MySQL, niente frontend: solo
l'essenza dell'Agentic RAG, con `DOCS` personalizzati su MIRA.

```python
# --- Import delle librerie necessarie ---
import os                              # per leggere le variabili d'ambiente (chiave API)
import json                            # per serializzare i risultati dei tool in stringhe JSON
import sqlite3                         # per il database in memoria degli ordini
from dotenv import load_dotenv         # carica le variabili dal file .env
from openai import OpenAI              # client ufficiale OpenAI (chat + embedding)

# 1) Setup: carica la chiave API dal file .env e crea il client OpenAI.
load_dotenv()                          # legge il file .env e popola os.environ
assert os.getenv("OPENAI_API_KEY"), "Imposta OPENAI_API_KEY nel .env"  # guardrail: senza chiave non si prosegue
client = OpenAI()                      # client unificato: usato sia per chat sia per embedding
MODEL = "gpt-4o-mini"                  # modello economico e veloce, ideale per laboratorio

# 2) Knowledge Base: la "memoria" documentale dell'agente.
# Ogni stringa è un documento che l'agente può recuperare con search_kb.
DOCS = [
    "Gli agenti MIRA possono usare tool: search_kb per i documenti, query_orders per gli ordini.",
    "Un agente può delegare a un altro agente tramite linked_agent_ids (multi-agent handoff).",
    "Il RAG supporta 4 backend vettoriali: Chroma (default), FAISS, Qdrant, fallback NumPy.",
    "Escalation: se un ordine resta pending oltre 72h aprire ticket high al magazzino.",
    "I connettori MCP espongono tool remoti SSE/HTTP come funzioni Python locali.",
    "Le skill si generano da linguaggio naturale: l'LLM produce lo JSON Schema del tool.",
]

# 3) Retriever semantico: cerca per SIGNIFICATO (embedding + cosine similarity).
# Formula:  sim(q,d) = (q · d) / (||q|| ||d||)
# ChromaDB se disponibile, altrimenti fallback NumPy (come nel notebook).
USE_CHROMA = True                      # flag: indica quale path è stato preso
try:
    import chromadb                    # vector database embedded
    from chromadb.utils import embedding_functions
    ef = embedding_functions.OpenAIEmbeddingFunction(
        api_key=os.getenv("OPENAI_API_KEY"), model_name="text-embedding-3-small")  # funzione embedding OpenAI
    coll = chromadb.Client().get_or_create_collection("kb", embedding_function=ef)  # collection = contenitore indicizzato
    coll.add(documents=DOCS, ids=[f"d{i}" for i in range(len(DOCS))])  # indicizza i documenti con id d0, d1, ...

    def search_kb(query: str, k: int = 3) -> str:
        res = coll.query(query_texts=[query], n_results=k)            # Chroma calcola embedding + similarità internamente
        return json.dumps(res["documents"][0], ensure_ascii=False)    # restituisce i k documenti più simili come JSON
except Exception:                      # fallback didattico se Chroma non è installato o fallisce
    USE_CHROMA = False
    import numpy as np                 # fallback con NumPy + cosine similarity manuale

    def _embed(texts):
        r = client.embeddings.create(model="text-embedding-3-small", input=texts)  # chiama l'API embedding di OpenAI
        return np.array([d.embedding for d in r.data])  # matrice: una riga per testo, una colonna per dimensione

    _M = _embed(DOCS)                  # indicizza una volta sola all'avvio (matrice documenti)

    def search_kb(query: str, k: int = 3) -> str:
        q = _embed([query])[0]         # embedding della query (un solo vettore)
        sims = _M @ q / (np.linalg.norm(_M, axis=1) * np.linalg.norm(q) + 1e-9)  # similarità coseno con tutti i documenti
        idx = sims.argsort()[::-1][:k]  # indici dei k documenti più simili (dal più al meno)
        return json.dumps([DOCS[i] for i in idx], ensure_ascii=False)  # restituisce i documenti migliori come JSON

# 4) Dato strutturato: SQLite in memoria con gli ordini.
db = sqlite3.connect(":memory:")       # DB in memoria: esiste solo durante l'esecuzione
db.execute("CREATE TABLE orders(id INT, status TEXT, days INT)")  # tabella ordini: id, stato, giorni di attesa
db.executemany("INSERT INTO orders VALUES (?,?,?)",
               [(1, "pending", 80), (2, "shipped", 2), (3, "pending", 10)])  # ordini di esempio
db.commit()                            # salva le modifiche

def query_orders(status: str) -> str:
    rows = db.execute("SELECT id, days FROM orders WHERE status=?", (status,)).fetchall()  # query parametrica (sicura)
    return json.dumps({"rows": [list(r) for r in rows]})  # restituisce le righe come JSON

# 5) Registry + Tools: collegano il NOME del tool (deciso dall'LLM) alla
#    FUNZIONE Python. Le description in TOOLS guidano la scelta del modello.
REGISTRY = {                           # rubrica: nome tool -> funzione Python da eseguire
    "search_kb": lambda query: search_kb(query),     # cerca nella Knowledge Base
    "query_orders": query_orders,                    # interroga il DB degli ordini
}
TOOLS = [                              # descrizione dei tool per il modello (formato OpenAI "function")
    {"type": "function", "function": {
        "name": "search_kb",           # nome che il modello userà per chiamare il tool
        "description": "Cerca nella Knowledge Base di MIRA: agenti, tool, RAG, MCP, escalation.",  # guida la scelta del modello
        "parameters": {"type": "object",
                       "properties": {"query": {"type": "string", "description": "Testo della ricerca semantica."}},
                       "required": ["query"]}}},  # parametro obbligatorio
    {"type": "function", "function": {
        "name": "query_orders",
        "description": "Ordini per stato (con giorni di attesa).",
        "parameters": {"type": "object",
                       "properties": {"status": {"type": "string", "enum": ["pending", "shipped", "cancelled"]}},  # valori ammessi
                       "required": ["status"]}}},
]

# 6) Agent loop: l'agente decide AUTONOMAMENTE se e quando chiamare i tool.
#    A ogni step: chiama il modello -> se c'è tool_call lo esegue e aggiunge
#    il risultato ai messaggi -> il modello ragiona di nuovo. Stop a max_steps.
def agent(task, max_steps=6):
    messages = [                       # stato conversazionale: si allunga a ogni step
        {"role": "system", "content": "Sei un agente MIRA. Usa i tool per rispondere e cita le fonti."},  # comportamento dell'agente
        {"role": "user", "content": task},  # richiesta dell'utente
    ]
    for s in range(max_steps):         # guardrail: massimo max_steps iterazioni (evita loop infiniti)
        m = client.chat.completions.create(model=MODEL, messages=messages, tools=TOOLS).choices[0].message  # chiama il modello con i tool disponibili
        messages.append(m)             # aggiunge la risposta del modello allo stato
        if not m.tool_calls:           # se non ci sono tool_calls, il modello ha prodotto la risposta finale
            return m.content
        for tc in m.tool_calls:        # esegue ogni tool call uno per uno
            print(f"[{s}] -> {tc.function.name}({tc.function.arguments})")  # log didattico: tool scelto + argomenti
            arguments = json.loads(tc.function.arguments)  # gli argomenti arrivano come stringa JSON: li converte in dict
            res = REGISTRY[tc.function.name](**arguments)   # dispatcher: cerca la funzione nel REGISTRY e la invoca
            messages.append({"role": "tool", "tool_call_id": tc.id, "content": res})  # aggiunge il risultato come messaggio role='tool'
    return "Max steps."                # guardrail: interrompe se l'agente non converge

# Test: multi-hop emergente (query_orders -> search_kb -> risposta).
print(agent("C'è un ordine pending da 80 giorni: cosa dice la procedura MIRA?"))
```

> Lanciato con `python basic_agent.py` (avendo un `.env` con `OPENAI_API_KEY`),
> stampa i passaggi dei tool e la risposta finale. **Tutta** la logica agentic
> è qui: il resto della piattaforma è generalizzazione di questi 6 blocchi.

I **nomi preservati** nel codice di produzione sono esattamente questi:
`DOCS`, `USE_CHROMA`, `_embed`, `_M`, `search_kb`, `query_orders`, `REGISTRY`,
`TOOLS`, `agent()`.

---

## Dal codice basilare alle funzioni avanzate

Ogni blocco del codice sopra è diventato un modulo della piattaforma. La
mappatura è diretta:

| Codice basilare | Diventa (piattaforma) | Cosa cambia |
|---|---|---|
| `client = OpenAI()` + `MODEL` | `app/core/llm_client.py` + `providers/` | Un solo wrapper per 4 provider: **OpenAI**, **Ollama** (locale, OpenAI-compatible), **Anthropic**, **Gemini**. Stessa firma `chat()`. |
| `DOCS = [...]` (lista in memoria) | `app/rag/` + tabella `rag_documents` su **MySQL** | I documenti si caricano dal frontend (PDF/txt/immagini), si chunkizzano e persistono. |
| `search_kb` con Chroma + fallback NumPy | `app/rag/backends/{chroma,faiss,qdrant,numpy}` | L'utente sceglie il **vector DB** in piattaforma. Stessa interfaccia, 4 backend. |
| `query_orders` su SQLite in memoria | `app/agents/tools/builtin/query_orders.py` | Tool builtin sempre disponibile, + `search_code` (cella 10 del notebook). |
| `REGISTRY` + `TOOLS` fissi | `app/agents/registry.py` `build_registry()` | Costruiti **dinamicamente** per agente: RAG collegato, funzioni custom, image_gen, web_search, premium_search, tool da connettori MCP, skill salvate. I nomi `REGISTRY`/`TOOLS` sono preservati. |
| `agent()` loop | `app/agents/loop.py` `agent()` | Stessa struttura del for-loop, ma con `LLMClient` unificato, `trace` osservabile, guardrail (max_steps, errori provider leggibili), `on_step` callback. |
| system prompt fisso `"Sei OpsAgent..."` | `Agent.instructions` (per agente) | Ogni agente ha le sue istruzioni, salvate su DB. |
| `max_steps=6` hardcoded | `RunIn.max_steps` + guardrail `app/agents/loop.py` | Limite configurabile per run, + timeout e messaggi di errore friendly. |

### Funzioni avanzate (oltre il notebook)

- **Auth JWT single-user** (`app/auth/`): registrazione libera + login, token
  Bearer. Le chiavi API si gestiscono da frontend e il backend le scrive in
  `.env` (`app/settings_app/`).
- **Agenti CRUD** (`app/agents/routes.py`): crea/modifica/elimina agenti, ognuno
  con provider, modello, temperatura, max_tokens, effort, strumenti integrati
  (Codice/Immagine/Ricerca/Ricerca Premium), RAG collegato e funzioni custom.
- **Multi-agent handoff** (`app/agents/multiagent.py`): un agente può
  "passare la mano" ad agenti collegati (`linked_agent_ids`).
- **Connettori MCP** (`app/connectors/`): tool remoti SSE/HTTP esposti come
  funzioni dell'agente.
- **Skills da linguaggio naturale** (`app/skills/`): l'LLM genera lo JSON
  Schema di una funzione partendo da una descrizione in italiano.
- **Output multi-formato** (`app/outputs/`): testo, Markdown, **DOCX**, **PPTX**,
  immagine (DALL-E/Gemini).
- **Sandbox con trace** (`app/sandbox/`): ogni esecuzione è salvata con lo
  storico degli step, visibile nel frontend.
- **Analisi Documento** (`app/doc_analysis/`): upload PDF, rendering pagine
  in PNG (`PyMuPDF`), estrazione testo+posizioni (`pdfplumber`), riquadri di
  delimitazione categorizzati (testo, immagini, date, entità, intestazioni,
  piè di pagina, tabelle, codice) e analisi con uno dei tuoi agenti scegliendo
  tra 7 formati di risposta.

---

## Stack

- **Backend**: Python 3.11+ / FastAPI / JWT (PyJWT+bcrypt) / MySQL (PyMySQL+SQLAlchemy).
- **Frontend**: React + Vite + TypeScript + TailwindCSS.
- **LLM**: OpenAI, Ollama (locale, OpenAI-compatible), Anthropic, Gemini — dietro `app/core/llm_client.py`.
- **RAG**: Chroma (default), FAISS, Qdrant local, fallback NumPy/cosine (fedele al notebook).
- **Analisi Documento**: `pdfplumber` (testo+posizioni) + `PyMuPDF/fitz` (rendering pagine PNG).

---

## Avvio rapido

### 1) MySQL
Crea un DB e un utente (o modifica `.env`):
```sql
CREATE DATABASE mira CHARACTER SET utf8mb4;
CREATE USER 'mira'@'localhost' IDENTIFIED BY 'changeme';
GRANT ALL ON mira.* TO 'mira'@'localhost';
```

### 2) Backend
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e .
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
> I provider/chroma/faiss/qdrant/docx/pptx/mcp sono importati **lazy**: l'app
> parte anche senza tutti gli SDK installati; installa i pesanti solo se usi la
> funzionalità corrispondente.

### 3) Frontend
```powershell
cd frontend
npm install
npm run dev
```
Apri http://localhost:5173 → registrati → imposta le chiavi API in
**Impostazioni** (salvate in `.env` dal backend).

### 4) Codice basilare (opzionale, per didattica)
Per provare il codice di partenza mostrato sopra senza tutta la piattaforma:
```powershell
pip install openai chromadb numpy python-dotenv
echo "OPENAI_API_KEY=sk-..." > .env
python basic_agent.py   # se lo hai salvato, oppure incollalo in un notebook
```

---

## Documentazione
- `docs/NOTEBOOK_MAPPING.md` — **mappatura cella notebook → codice** (obbligatoria).
- `docs/ARCHITECTURE.md` — architettura generale.
- `docs/RAG.md` — sistema RAG e backend vettoriali.
- `docs/AGENTS.md` — agent loop, registry, multi-agent.
- `docs/MCP.md` — connettori MCP online.
- `docs/SKILLS.md` — skill da linguaggio naturale.
- `docs/FORMATS.md` — formati di output.
- `docs/AUTH.md` — auth JWT single-user.
- `docs/LIMITS.md` — limiti e guardrail (cella 9).

## Struttura
```
backend/app/
  main.py  config.py
  core/llm_client.py + providers/{openai,ollama(=openai),anthropic,gemini}_provider.py
  auth/{jwt_utils,deps,routes,schemas}.py
  db/{__init__,models}.py
  rag/{knowledge_base,retriever,backends/{base,chroma,faiss,qdrant,numpy},routes,schemas}.py
  agents/{loop,registry,multiagent,routes,schemas}.py
  agents/tools/{builtin/{query_orders,search_code},custom,image_gen,web_search}.py
  doc_analysis/{extractor,routes,schemas}.py        # Analisi Documento (pdfplumber+PyMuPDF)
  sandbox/routes.py  connectors/{mcp_client,routes}.py  skills/{generator,routes}.py
  outputs/{renderer,routes}.py  settings_app/routes.py
frontend/src/{App,main,lib/{api,auth,types},components/ui,pages/*}.tsx
docs/*.md
```

## Regole di progetto
- **Non committare chiavi.** Le chiavi API si gestiscono via frontend (salvate in `.env` dal backend).
- **Single-user**: registrazione libera, poi login JWT.
- **Commenta il codice in italiano** (coerenza col notebook).
- La struttura del notebook `03_agentic_rag_commentato.ipynb` è **riferimento obbligatorio**; la mappatura cella→codice è in `docs/NOTEBOOK_MAPPING.md`.
