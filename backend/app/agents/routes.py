"""Rotte agents: CRUD, tools, esecuzione, providers, sandbox run."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.auth.deps import get_current_user
from app.db import get_db
from app.db.models import User, Agent, Tool
from app.agents.schemas import (
    AgentCreate, AgentUpdate, AgentOut, ToolIn, ToolOut, RunIn, RunOut, ProvidersOut,
)
from app.agents.loop import agent as run_agent
from app.agents.multiagent import run_multiagent
from app.core.llm_client import PROVIDERS, DEFAULT_MODELS

router = APIRouter(prefix="/agents", tags=["agents"])


def _to_out(a: Agent) -> AgentOut:
    return AgentOut(
        id=a.id, name=a.name, instructions=a.instructions or "",
        model_provider=a.model_provider, model_name=a.model_name,
        temperature=float(a.temperature or 0.7), max_tokens=a.max_tokens or 1024,
        effort=a.effort or "", image_gen_enabled=bool(a.image_gen_enabled),
        web_search_enabled=bool(a.web_search_enabled),
        code_enabled=bool(getattr(a, "code_enabled", False)),
        premium_search_enabled=bool(getattr(a, "premium_search_enabled", False)),
        rag_id=getattr(a, "rag_id", None),
        linked_agent_ids=a.linked_agent_ids or [],
        tools=[ToolOut(id=t.id, name=t.name, description=t.description or "",
                       schema_strict=bool(t.schema_strict), parameters=t.parameters or {},
                       kind=t.kind) for t in a.tools],
    )


@router.get("/providers", response_model=ProvidersOut)
def providers():
    """Restituisce provider supportati, capacità e modelli di default."""
    return ProvidersOut(providers=PROVIDERS, default_models=DEFAULT_MODELS)


@router.post("", response_model=AgentOut)
def create_agent(body: AgentCreate, db: Session = Depends(get_db),
                 user: User = Depends(get_current_user)) -> AgentOut:
    a = Agent(
        user_id=user.id, name=body.name, instructions=body.instructions,
        model_provider=body.model_provider, model_name=body.model_name,
        temperature=str(body.temperature), max_tokens=body.max_tokens, effort=body.effort,
        image_gen_enabled=body.image_gen_enabled, web_search_enabled=body.web_search_enabled,
        code_enabled=body.code_enabled, premium_search_enabled=body.premium_search_enabled,
        rag_id=body.rag_id, linked_agent_ids=body.linked_agent_ids,
    )
    db.add(a)
    db.flush()
    for t in body.tools:
        db.add(Tool(agent_id=a.id, name=t.name, description=t.description,
                    schema_strict=t.schema_strict, parameters=t.parameters, kind=t.kind))
    db.commit()
    db.refresh(a)
    return _to_out(a)


@router.get("", response_model=list[AgentOut])
def list_agents(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[AgentOut]:
    return [_to_out(a) for a in db.query(Agent).filter(Agent.user_id == user.id).all()]


@router.get("/{agent_id}", response_model=AgentOut)
def get_agent(agent_id: int, db: Session = Depends(get_db),
              user: User = Depends(get_current_user)) -> AgentOut:
    a = db.get(Agent, agent_id)
    if not a or a.user_id != user.id:
        raise HTTPException(404, "Agente non trovato")
    return _to_out(a)


@router.patch("/{agent_id}", response_model=AgentOut)
def update_agent(agent_id: int, body: AgentUpdate, db: Session = Depends(get_db),
                 user: User = Depends(get_current_user)) -> AgentOut:
    a = db.get(Agent, agent_id)
    if not a or a.user_id != user.id:
        raise HTTPException(404, "Agente non trovato")
    data = body.model_dump(exclude_unset=True)
    for k, v in data.items():
        if k == "temperature":
            a.temperature = str(v)
        else:
            setattr(a, k, v)
    db.commit()
    db.refresh(a)
    return _to_out(a)


@router.delete("/{agent_id}")
def delete_agent(agent_id: int, db: Session = Depends(get_db),
                 user: User = Depends(get_current_user)) -> dict:
    a = db.get(Agent, agent_id)
    if not a or a.user_id != user.id:
        raise HTTPException(404, "Agente non trovato")
    db.delete(a)
    db.commit()
    return {"deleted": True}


@router.post("/{agent_id}/tools", response_model=ToolOut)
def add_tool(agent_id: int, body: ToolIn, db: Session = Depends(get_db),
             user: User = Depends(get_current_user)) -> ToolOut:
    a = db.get(Agent, agent_id)
    if not a or a.user_id != user.id:
        raise HTTPException(404, "Agente non trovato")
    t = Tool(agent_id=a.id, name=body.name, description=body.description,
             schema_strict=body.schema_strict, parameters=body.parameters, kind=body.kind)
    db.add(t)
    db.commit()
    db.refresh(t)
    return ToolOut(id=t.id, name=t.name, description=t.description or "",
                   schema_strict=bool(t.schema_strict), parameters=t.parameters or {}, kind=t.kind)


@router.delete("/{agent_id}/tools/{tool_id}")
def delete_tool(agent_id: int, tool_id: int, db: Session = Depends(get_db),
                user: User = Depends(get_current_user)) -> dict:
    """Elimina un tool personalizzato di un agente."""
    a = db.get(Agent, agent_id)
    if not a or a.user_id != user.id:
        raise HTTPException(404, "Agente non trovato")
    t = db.get(Tool, tool_id)
    if not t or t.agent_id != agent_id:
        raise HTTPException(404, "Tool non trovato")
    db.delete(t)
    db.commit()
    return {"deleted": True}


@router.post("/{agent_id}/run", response_model=RunOut)
def run_agent_route(agent_id: int, body: RunIn, db: Session = Depends(get_db),
                    user: User = Depends(get_current_user)) -> RunOut:
    """Esegue l'agente (con eventuale multi-agent linking)."""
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

    # Salva l'esecuzione come sandbox run (storico).
    from app.db.models import SandboxRun
    db.add(SandboxRun(user_id=user.id, agent_id=a.id, input_text=body.task,
                      output_text=result["answer"], trace=result["trace"], max_steps=body.max_steps))
    db.commit()

    return RunOut(answer=result["answer"], trace=result["trace"], images=result["images"])
