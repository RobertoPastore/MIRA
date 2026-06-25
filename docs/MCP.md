# Connettori MCP online

Recupero di server **MCP remoti** via **SSE** o **streamable HTTP** (nessuno
spawn di processi locali, pulito anche su Windows).

## Implementazione (`connectors/mcp_client.py`)
- `_connect_sse(url)` / `_connect_http(url)` — transport `mcp` SDK.
- `_list_tools(url, transport)` — `ClientSession.initialize()` + `list_tools()`;
  converte `name/description/inputSchema` in descrittori OpenAI-style.
- `_call_tool(url, transport, name, arguments)` — `session.call_tool(...)` →
  JSON dei content block testuali.
- Wrapper sincroni via event loop dedicato (compatibile con FastAPI sync routes).

## Integrazione con gli agenti
In `agents/registry.build_registry`, per ogni connettore dell'utente si
recuperano i tool remoti e si registrano nel `REGISTRY`/`TOOLS`. Quando
l'agente chiama un tool MCP, `invoke_mcp_tool` contatta il server online.

## API
- `POST /connectors` — `{ name, url, transport }`.
- `GET /connectors` — elenco.
- `DELETE /connectors/{id}`.
- `GET /connectors/{id}/tools` — tool esposti dal server online.

## Esempio
```
POST /connectors  {"name":"math","url":"https://mcp.example.com/sse","transport":"sse"}
GET  /connectors/1/tools
```
