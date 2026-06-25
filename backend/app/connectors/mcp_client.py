"""Connettori MCP personalizzati (richiesta.md: "Connettori: possibilità di
aggiungere MCP personalizzati").

Recupero di MCP **online**: ci colleghiamo a server MCP remoti via SSE o
streamable HTTP (nessuno spawn di processi locali). I tool esposti dal server
vengono registrati nel REGISTRY dell'agente (vedi app.agents.registry).
"""
from __future__ import annotations

import asyncio
import json
from typing import Any

from app.config import settings


def _connect_sse(url: str):
    """Crea i transport SSE per un server MCP online."""
    from mcp.client.sse import sse_client
    return sse_client(url)


def _connect_http(url: str):
    """Crea i transport streamable HTTP per un server MCP online."""
    try:
        from mcp.client.streamable_http import streamablehttp_client
        return streamablehttp_client(url)
    except Exception:
        # Fallback SSE se HTTP non disponibile.
        return _connect_sse(url)


def _run(coro):
    """Esegue una coroutine in un event loop dedicato (compatibile sync)."""
    try:
        loop = asyncio.get_event_loop()
        if loop.is_running():
            # Siamo dentro un loop: creiamo un thread.
            import threading
            out: dict = {}
            def _worker():
                new_loop = asyncio.new_event_loop()
                try:
                    out["res"] = new_loop.run_until_complete(coro)
                except Exception as e:
                    out["err"] = e
                finally:
                    new_loop.close()
            t = threading.Thread(target=_worker)
            t.start()
            t.join()
            if "err" in out:
                raise out["err"]
            return out.get("res")
    except RuntimeError:
        pass
    return asyncio.run(coro)


async def _list_tools(url: str, transport: str) -> list[dict]:
    """Si collega al server MCP e restituisce i descrittori dei tool."""
    from mcp import ClientSession
    ctx = _connect_http(url) if transport == "http" else _connect_sse(url)
    # I context manager asincroni restituiscono (read, write) o (read, write, _).
    async with ctx as streams:
        read, write = streams[0], streams[1]
        async with ClientSession(read, write) as session:
            await session.initialize()
            res = await session.list_tools()
            out = []
            for t in res.tools:
                out.append({
                    "name": t.name,
                    "description": t.description or "",
                    "inputSchema": t.inputSchema or {"type": "object", "properties": {}},
                })
            return out


async def _call_tool(url: str, transport: str, name: str, arguments: dict) -> str:
    """Invoca un tool sul server MCP online."""
    from mcp import ClientSession
    ctx = _connect_http(url) if transport == "http" else _connect_sse(url)
    async with ctx as streams:
        read, write = streams[0], streams[1]
        async with ClientSession(read, write) as session:
            await session.initialize()
            res = await session.call_tool(name, arguments=arguments)
            # res.content è una lista di content block (text, image, ...).
            texts = []
            for c in res.content:
                if hasattr(c, "text"):
                    texts.append(c.text)
                else:
                    texts.append(str(c))
            return json.dumps({"result": texts}, ensure_ascii=False)


def list_mcp_tools_for_user(connector) -> list[dict]:
    """Restituisce i descrittori OpenAI-style dei tool di un connettore MCP."""
    try:
        tools = _run(_list_tools(connector.url, connector.transport or "sse"))
    except Exception as e:
        return [{
            "type": "function",
            "function": {
                "name": f"mcp_error_{connector.id}",
                "description": f"Errore di connessione MCP: {e}",
                "parameters": {"type": "object", "properties": {}},
            }
        }]
    out = []
    for t in tools:
        out.append({
            "type": "function",
            "function": {
                "name": t["name"],
                "description": t["description"],
                "parameters": t["inputSchema"],
            },
        })
    return out


def invoke_mcp_tool(connector, tool_name: str, arguments: dict) -> str:
    """Invoca un tool MCP online e restituisce il risultato come JSON string."""
    try:
        return _run(_call_tool(connector.url, connector.transport or "sse", tool_name, arguments))
    except Exception as e:
        return json.dumps({"error": f"MCP invoke failed: {e}"}, ensure_ascii=False)
