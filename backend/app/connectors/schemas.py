"""Schema Pydonic per connettori MCP."""
from __future__ import annotations

from pydantic import BaseModel


class ConnectorCreate(BaseModel):
    name: str
    url: str
    transport: str = "sse"  # sse | http


class ConnectorOut(BaseModel):
    id: int
    name: str
    url: str
    transport: str


class MCPToolOut(BaseModel):
    name: str
    description: str
    inputSchema: dict
