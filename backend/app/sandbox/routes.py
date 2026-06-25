"""Rotte sandbox: esecuzione di test di un agente con trace osservabile.

La sandbox usa la stessa funzione `agent()` ma espone il trace step-by-step,
coerente con la cella 9 (limiti/osservabilità) e la richiesta "Sandbox di test
per l'agent o per gli agents".
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.auth.deps import get_current_user
from app.db import get_db
from app.db.models import User, Agent, SandboxRun
from app.agents.loop import agent as run_agent
from app.agents.schemas import RunIn, RunOut
from app.agents.multiagent import run_multiagent

router = APIRouter(prefix="/sandbox", tags=["sandbox"])


@router.post("/{agent_id}/run", response_model=RunOut)
def sandbox_run(agent_id: int, body: RunIn, db: Session = Depends(get_db),
                user: User = Depends(get_current_user)) -> RunOut:
    """Esegue un agente in sandbox e restituisce risposta + trace."""
    a = db.get(Agent, agent_id)
    if not a or a.user_id != user.id:
        raise HTTPException(404, "Agente non trovato")

    temp = body.temperature if body.temperature is not None else float(a.temperature or 0.7)
    maxt = body.max_tokens if body.max_tokens is not None else (a.max_tokens or 1024)
    eff = body.effort if body.effort is not None else (a.effort or "")

    if a.linked_agent_ids:
        result = run_multiagent(body.task, a, db, max_steps=body.max_steps)
    else:
        try:
            result = run_agent(body.task, a, db, max_steps=body.max_steps,
                               temperature=temp, max_tokens=maxt, effort=eff)
        except Exception as e:
            raise HTTPException(400, f"Errore esecuzione agente: {e}")

    run = SandboxRun(user_id=user.id, agent_id=a.id, input_text=body.task,
                     output_text=result["answer"], trace=result["trace"], max_steps=body.max_steps)
    db.add(run)
    db.commit()
    return RunOut(answer=result["answer"], trace=result["trace"], images=result["images"])


@router.get("/runs", response_model=list[dict])
def list_runs(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[dict]:
    rs = db.query(SandboxRun).filter(SandboxRun.user_id == user.id).order_by(SandboxRun.created_at.desc()).limit(50).all()
    return [{"id": r.id, "agent_id": r.agent_id, "input_text": r.input_text,
             "output_text": r.output_text, "trace": r.trace, "created_at": str(r.created_at)} for r in rs]
