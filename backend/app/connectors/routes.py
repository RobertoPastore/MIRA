"""Rotte connettori MCP online: CRUD + lista tool remoti."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.auth.deps import get_current_user
from app.db import get_db
from app.db.models import User, Connector
from app.connectors.mcp_client import list_mcp_tools_for_user
from app.connectors.schemas import ConnectorCreate, ConnectorOut, MCPToolOut

router = APIRouter(prefix="/connectors", tags=["connectors"])


@router.post("", response_model=ConnectorOut)
def create_connector(body: ConnectorCreate, db: Session = Depends(get_db),
                     user: User = Depends(get_current_user)) -> ConnectorOut:
    c = Connector(user_id=user.id, name=body.name, url=body.url, transport=body.transport)
    db.add(c)
    db.commit()
    db.refresh(c)
    return ConnectorOut(id=c.id, name=c.name, url=c.url, transport=c.transport)


@router.get("", response_model=list[ConnectorOut])
def list_connectors(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[ConnectorOut]:
    cs = db.query(Connector).filter(Connector.user_id == user.id).all()
    return [ConnectorOut(id=c.id, name=c.name, url=c.url, transport=c.transport) for c in cs]


@router.delete("/{connector_id}")
def delete_connector(connector_id: int, db: Session = Depends(get_db),
                     user: User = Depends(get_current_user)) -> dict:
    c = db.get(Connector, connector_id)
    if not c or c.user_id != user.id:
        raise HTTPException(404, "Connettore non trovato")
    db.delete(c)
    db.commit()
    return {"deleted": True}


@router.get("/{connector_id}/tools", response_model=list[MCPToolOut])
def list_tools(connector_id: int, db: Session = Depends(get_db),
               user: User = Depends(get_current_user)) -> list[MCPToolOut]:
    """Recupera i tool esposti da un server MCP online."""
    c = db.get(Connector, connector_id)
    if not c or c.user_id != user.id:
        raise HTTPException(404, "Connettore non trovato")
    raw = list_mcp_tools_for_user(c)
    out = []
    for t in raw:
        fn = t.get("function", t)
        out.append(MCPToolOut(name=fn["name"], description=fn.get("description", ""),
                              inputSchema=fn.get("parameters", {"type": "object", "properties": {}})))
    return out
