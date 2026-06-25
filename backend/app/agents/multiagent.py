"""Multi-agent linking (richiesta.md: "collegamento con più agents").

Implementa un grafo di agenti con handoff: l'agente principale può delegare
sotto-task agli agenti collegati (`linked_agent_ids`). Ogni agente figlio
viene eseguito con il proprio loop; il risultato torna come observation.
"""
from __future__ import annotations

import json

from sqlalchemy.orm import Session

from app.db.models import Agent
from app.agents.loop import agent as run_agent


def run_multiagent(task: str, root_agent: Agent, db: Session, max_steps: int = 6,
                   depth: int = 0, max_depth: int = 3) -> dict:
    """Esegue l'agente radice e gestisce l'handoff verso agenti collegati.

    Per MVP: l'agente radice ha un tool `delegate(agent_name, subtask)` che
    invoca l'agente collegato. Qui eseguiamo prima l'agente radice; se il
    trace contiene una chiamata `delegate`, eseguiamo il sotto-agente.
    """
    if depth > max_depth:
        return {"answer": "Profondità multi-agent massima raggiunta.", "trace": [], "images": []}

    # Costruisce un tool `delegate` se ci sono agenti collegati.
    linked_ids = root_agent.linked_agent_ids or []
    linked: list[Agent] = [db.get(Agent, i) for i in linked_ids]
    linked = [a for a in linked if a is not None]
    by_name = {a.name: a for a in linked}

    # Eseguiamo l'agente radice. Iniettiamo la possibilità di delega via prompt.
    delegate_hint = ""
    if linked:
        names = ", ".join(by_name.keys())
        delegate_hint = f"\nPuoi delegare sotto-task a questi agenti: {names}. " \
                        f"Rispondi con un blocco [DELEGATE: agent_name | subtask] per delegare."
    original_instructions = root_agent.instructions
    root_agent.instructions = (original_instructions or "") + delegate_hint

    try:
        result = run_agent(task, root_agent, db, max_steps=max_steps)
    finally:
        root_agent.instructions = original_instructions

    # Post-processione: cerca deleghe nel trace/answer ed esegue i sotto-agenti.
    answer = result["answer"] or ""
    if "[DELEGATE:" in answer and linked:
        for line in [l.strip() for l in answer.split("]") if "[DELEGATE:" in l]:
            try:
                inner = line.split("[DELEGATE:", 1)[1]
                name, subtask = inner.split("|", 1)
                name, subtask = name.strip(), subtask.strip()
                if name in by_name:
                    sub = run_multiagent(subtask, by_name[name], db, max_steps=max_steps,
                                         depth=depth + 1, max_depth=max_depth)
                    answer = answer.replace(line + "]", f"\n[Delega a {name}: {sub['answer']}]")
            except Exception:
                continue
        result["answer"] = answer

    return result
