"""Registry dei tool (cella 6 del notebook).

Nel notebook:
    REGISTRY = {"search_kb": lambda query: search_kb(query), "query_orders": query_orders}
    TOOLS = [ ... descrittori ... ]

Qui generalizziamo: il REGISTRY e TOOLS vengono costruiti dinamicamente per
ciascun agente in base a:
- builtin: query_orders, search_code
- RAG collegato: search_kb
- funzioni personalizzate dell'utente
- image_gen / web_search (se abilitati e supportati)
- tool esposti da connettori MCP online
- skill salvate (trattate come tool custom)

I nomi `REGISTRY` e `TOOLS` sono preservati.
"""
from __future__ import annotations

import json
from typing import Callable

from app.core.llm_client import supports
from app.agents.tools.builtin.query_orders import query_orders, QUERY_ORDERS_TOOL
from app.agents.tools.builtin.search_code import search_code, SEARCH_CODE_TOOL
from app.agents.tools.custom import run_custom_tool, custom_tool_descriptor
from app.agents.tools.image_gen import image_gen_descriptor
from app.agents.tools.web_search import web_search, web_search_descriptor
from app.agents.tools.image_gen import tool_generate_image
from app.connectors.mcp_client import list_mcp_tools_for_user


def build_registry(agent, db) -> tuple[dict[str, Callable], list[dict]]:
    """Costruisce REGISTRY e TOOLS per un agente (modello ORM Agent + sessione).

    Restituisce (REGISTRY, TOOLS) come nel notebook, ma popolati dinamicamente.
    """
    REGISTRY: dict[str, Callable] = {}
    TOOLS: list[dict] = []

    # 1) RAG collegato -> search_kb (fedele al notebook).
    # L'agente ha un rag_id esplicito; se non impostato, nessun search_kb.
    from app.db.models import Rag
    rag_id = getattr(agent, "rag_id", None)
    rag = db.get(Rag, rag_id) if rag_id else None
    if rag and rag.user_id == agent.user_id:
        from app.rag.retriever import get_retriever, rag_persist_path
        # Re-indicizza sempre i documenti del RAG: così aggiunge/documenti
        # caricati dopo la creazione del retriever cached (sincronia RAG<->agent).
        from app.rag.retriever import reset_retriever
        reset_retriever(rag.id)
        r = get_retriever(rag.id, rag.backend, rag.persist_path, rag.embedding_model)
        docs = [d.content for d in rag.documents]
        if docs:
            r.add(docs, ids=[f"d{d.id}" for d in rag.documents])
        def custom_search_kb(query, _r=r, _rag_docs=rag.documents):
            raw = _r.search_kb(query)
            try:
                import json
                results = json.loads(raw)
                enhanced_results = []
                for res_text in results:
                    matched_fname = "Sconosciuto"
                    for d in _rag_docs:
                        if d.content == res_text:
                            meta = d.meta or {}
                            fname = meta.get("filename", "Sconosciuto")
                            chunk = meta.get("chunk", 1)
                            total = meta.get("total_chunks", 1)
                            matched_fname = f"{fname} (Chunk {chunk}/{total})" if total > 1 else fname
                            break
                    enhanced_results.append(f"[Fonte: {matched_fname}]\n{res_text}")
                return json.dumps(enhanced_results, ensure_ascii=False)
            except Exception:
                return raw

        REGISTRY["search_kb"] = custom_search_kb
        TOOLS.append({
            "type": "function",
            "function": {
                "name": "search_kb",
                "description": (
                    "Cerca nei documenti forniti e nella Knowledge Base. "
                    "Usa questo tool per trovare informazioni contenute nei file caricati dall'utente (es. CV, manuali, documenti, policy). "
                    "ATTENZIONE: Quando usi questo tool e trovi un'informazione utile, DEVI citare esplicitamente la fonte alla fine della tua risposta testuale, usando il nome indicato in [Fonte: ...]."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {"query": {"type": "string", "description": "Testo della ricerca semantica nella Knowledge Base."}},
                    "required": ["query"],
                },
            },
        })

    # 2) Builtin: query_orders (cella 5) — sempre disponibile.
    REGISTRY["query_orders"] = query_orders
    TOOLS.append(QUERY_ORDERS_TOOL)

    # search_code (cella 10) — solo se l'utente ha abilitato "Codice".
    if getattr(agent, "code_enabled", False):
        REGISTRY["search_code"] = lambda query: search_code(query)
        TOOLS.append(SEARCH_CODE_TOOL)

    # 3) Funzioni personalizzate dell'utente.
    for t in agent.tools:
        if t.kind == "custom":
            REGISTRY[t.name] = (lambda name=t.name, desc=t.description, schema=t.parameters, strict=t.schema_strict:
                                lambda **arguments: run_custom_tool(name, desc, schema, arguments, strict=strict))()
            TOOLS.append(custom_tool_descriptor(t.name, t.description, t.parameters))

    # 4) Image generation (se abilitato e supportato).
    if agent.image_gen_enabled and supports(agent.model_provider, "image_gen"):
        REGISTRY["generate_image"] = (lambda provider=agent.model_provider, model=agent.model_name:
                                      lambda prompt: tool_generate_image(provider, model, prompt))()
        TOOLS.append(image_gen_descriptor())

    # 5) Web search (se abilitato).
    if agent.web_search_enabled:
        REGISTRY["web_search"] = web_search
        TOOLS.append(web_search_descriptor())

    # 5b) Ricerca Premium (se abilitata): usa web_search con più risultati.
    if getattr(agent, "premium_search_enabled", False):
        REGISTRY["premium_search"] = lambda query: web_search(query, k=10)
        TOOLS.append({
            "type": "function",
            "function": {
                "name": "premium_search",
                "description": "Ricerca web avanzata con più risultati dettagliati. Usa per analisi approfondite.",
                "parameters": {
                    "type": "object",
                    "properties": {"query": {"type": "string", "description": "Query di ricerca approfondita."}},
                    "required": ["query"],
                },
            },
        })

    # 6) Tool da connettori MCP online dell'utente.
    try:
        from app.db.models import Connector
        conns = db.query(Connector).filter(Connector.user_id == agent.user_id).all()
        for c in conns:
            tools = list_mcp_tools_for_user(c)
            for td in tools:
                name = td.get("function", {}).get("name") or td.get("name")
                if name and name not in REGISTRY:
                    REGISTRY[name] = (lambda _c=c, _name=name:
                                      lambda **arguments: _invoke_mcp(_c, _name, arguments))()
                    TOOLS.append(td if "function" in td else {"type": "function", "function": td})
    except Exception:
        # MCP opzionale: ignoriamo errori di connessione in build.
        pass

    return REGISTRY, TOOLS


def _invoke_mcp(connector, tool_name: str, arguments: dict) -> str:
    """Invoca un tool esposto da un connettore MCP online."""
    from app.connectors.mcp_client import invoke_mcp_tool
    return invoke_mcp_tool(connector, tool_name, arguments)
