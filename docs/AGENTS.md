# Agents — loop, registry, multi-agent

## Agent loop (`agents/loop.py::agent()`)
Fedele alla cella 7 del notebook:
```python
def agent(task, agent_obj, db, max_steps=6, ...):
    REGISTRY, TOOLS = build_registry(agent_obj, db)
    cli = LLMClient(provider=agent_obj.model_provider)
    messages = [{"role":"system","content":agent_obj.instructions},
                {"role":"user","content":task}]
    for s in range(max_steps):
        m = cli.chat(model=MODEL, messages=messages, tools=TOOLS, ...)
        messages.append(assistant_msg_with_tool_calls)
        if not m.tool_calls: return {"answer": m.content, "trace": ..., "images": ...}
        for tc in m.tool_calls:
            arguments = json.loads(tc.arguments)
            res = REGISTRY[tc.name](**arguments)
            messages.append({"role":"tool","tool_call_id":tc.id,"content":res})
    return {"answer":"Max steps.", ...}
```
Generalizzazioni: client unificato (`LLMClient`), system prompt da
`agent.instructions`, trace osservabile, parametri `temperature/max_tokens/effort`.

## Registry (`agents/registry.py::build_registry`)
Costruisce dinamicamente `REGISTRY` (nome→callable) e `TOOLS` (descrittori):
1. `search_kb` — primo RAG dell'utente (cella 4/6).
2. `query_orders` — builtin SQLite (cella 5).
3. `search_code` — builtin su `CODE_DOCS` (cella 10).
4. tool **custom** dell'utente (nome/descrizione/schema/params JSON).
5. `generate_image` — se `image_gen_enabled` e provider supporta (mappa capacità).
6. `web_search` — se `web_search_enabled`.
7. tool da **connettori MCP online** dell'utente.

## Multi-agent (`agents/multiagent.py`)
Collegamento tra agenti via `linked_agent_ids`. L'agente radice riceve un hint
per delegare (`[DELEGATE: agent_name | subtask]`); il sotto-agente viene
eseguito con il proprio loop, con `max_depth` anti-ricorsione.

## API
- `GET /agents/providers` — provider + capacità + modelli default.
- `POST /agents` / `GET /agents` / `GET /agents/{id}` / `PATCH` / `DELETE`.
- `POST /agents/{id}/tools` — aggiunge tool custom.
- `POST /agents/{id}/run` — esegue (con multi-agent se `linked_agent_ids`).

## Esempio multi-hop (cella 8)
Task: "ordine pending da 80 giorni, cosa fare?"
1. `query_orders(status="pending")` → vede 80 giorni.
2. `search_kb("escalation pending oltre 72h")` → recupera policy.
3. Risposta cita la procedura.
La sequenza **emerge** dal loop, non è hard-coded.
