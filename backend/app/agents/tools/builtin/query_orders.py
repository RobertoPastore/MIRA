"""Database operativo simulato + tool `query_orders` (cella 5 del notebook).

Riproduce FEDELMENTE la cella 5:

    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE orders(id INT, status TEXT, days INT)")
    db.executemany("INSERT INTO orders VALUES (?,?,?)", [
        (1, "pending", 80), (2, "shipped", 2), (3, "pending", 10)
    ])
    db.commit()

    def query_orders(status: str) -> str:
        rows = db.execute("SELECT id, days FROM orders WHERE status=?", (status,)).fetchall()
        return json.dumps({"rows": rows})

Manteniamo SQLite in-memory come demo della fonte dati strutturata, distinta
dal MySQL usato per la persistenza applicativa (utenti/agenti/RAG).
"""
from __future__ import annotations

import json
import sqlite3
import threading

# DB in memoria condiviso tra le richieste (thread-safe con un lock).
_db = sqlite3.connect(":memory:", check_same_thread=False)
_lock = threading.Lock()

_db.execute("CREATE TABLE orders(id INT, status TEXT, days INT)")
_db.executemany(
    "INSERT INTO orders VALUES (?,?,?)",
    [
        (1, "pending", 80),
        (2, "shipped", 2),
        (3, "pending", 10),
    ],
)
_db.commit()


def query_orders(status: str) -> str:
    """Cerca gli ordini in base allo stato.

    Parametri:
    - status: stato dell'ordine, ad esempio 'pending' o 'shipped'.

    Restituisce:
    - JSON con righe nella forma (id ordine, giorni di attesa).
    """
    # Query parametrica: evita concatenazione di stringhe SQL.
    with _lock:
        rows = _db.execute(
            "SELECT id, days FROM orders WHERE status=?",
            (status,),
        ).fetchall()
    return json.dumps({"rows": [list(r) for r in rows]})


# Descrizione del tool per il modello (stile TOOLS del notebook).
QUERY_ORDERS_TOOL = {
    "type": "function",
    "function": {
        "name": "query_orders",
        "description": "Ordini per stato (con giorni di attesa).",
        "parameters": {
            "type": "object",
            "properties": {
                "status": {
                    "type": "string",
                    "enum": ["pending", "shipped", "cancelled"],
                    "description": "Stato dell'ordine da cercare.",
                }
            },
            "required": ["status"],
        },
    },
}
