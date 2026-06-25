"""Tool ricerca web (richiesta.md: "ricerca web").

MVP: usa un endpoint HTTP pubblico (DuckDuckGo HTML) via httpx per estrarre
risultati testuali. Disabilitabile per provider che non lo supportano.
"""
from __future__ import annotations

import json
import httpx
import re


def web_search(query: str, k: int = 5) -> str:
    """Esegue una ricerca web e restituisce i primi risultati testuali.

    MVP via DuckDuckGo HTML (nessuna chiave richiesta). In produzione si
    integrerebbe un search API (Brave, Serper, Tavily).
    """
    try:
        r = httpx.get("https://html.duckduckgo.com/html/", params={"q": query},
                       timeout=15, headers={"User-Agent": "Mozilla/5.0"})
        text = r.text
        # Estrai risultati (titoli + snippet) dal HTML.
        results = []
        for m in re.finditer(r'class="result__a"[^>]*>(.*?)</a>.*?class="result__snippet"[^>]*>(.*?)</', text, re.S):
            title = re.sub("<[^>]+>", "", m.group(1)).strip()
            snippet = re.sub("<[^>]+>", "", m.group(2)).strip()
            results.append({"title": title, "snippet": snippet})
            if len(results) >= k:
                break
        return json.dumps({"results": results}, ensure_ascii=False)
    except Exception as e:
        return json.dumps({"error": str(e)}, ensure_ascii=False)


def web_search_descriptor() -> dict:
    return {
        "type": "function",
        "function": {
            "name": "web_search",
            "description": "Cerca sul web (risultati testuali). Usa per fatti recenti o non in KB.",
            "parameters": {
                "type": "object",
                "properties": {"query": {"type": "string"}, "k": {"type": "integer", "default": 5}},
                "required": ["query"],
            },
        },
    }
