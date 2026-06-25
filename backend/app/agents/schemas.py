"""Schema Pydantic per agents, tools, esecuzione."""
from __future__ import annotations

from pydantic import BaseModel, Field


class ToolIn(BaseModel):
    name: str
    description: str = ""
    schema_strict: bool = False
    parameters: dict = Field(default_factory=dict)
    kind: str = "custom"  # custom | builtin | image_gen | web_search


class ToolOut(BaseModel):
    id: int
    name: str
    description: str
    schema_strict: bool
    parameters: dict
    kind: str


class AgentCreate(BaseModel):
    name: str
    instructions: str = ""
    model_provider: str = "openai"
    model_name: str = "gpt-4o-mini"
    temperature: float = 0.7
    max_tokens: int = 1024
    effort: str = ""
    image_gen_enabled: bool = False
    web_search_enabled: bool = False
    code_enabled: bool = False
    premium_search_enabled: bool = False
    rag_id: int | None = None
    linked_agent_ids: list[int] = Field(default_factory=list)
    tools: list[ToolIn] = Field(default_factory=list)


class AgentUpdate(BaseModel):
    name: str | None = None
    instructions: str | None = None
    model_provider: str | None = None
    model_name: str | None = None
    temperature: float | None = None
    max_tokens: int | None = None
    effort: str | None = None
    image_gen_enabled: bool | None = None
    web_search_enabled: bool | None = None
    code_enabled: bool | None = None
    premium_search_enabled: bool | None = None
    rag_id: int | None = None
    linked_agent_ids: list[int] | None = None


class AgentOut(BaseModel):
    id: int
    name: str
    instructions: str
    model_provider: str
    model_name: str
    temperature: float
    max_tokens: int
    effort: str
    image_gen_enabled: bool
    web_search_enabled: bool
    code_enabled: bool = False
    premium_search_enabled: bool = False
    rag_id: int | None = None
    linked_agent_ids: list[int]
    tools: list[ToolOut] = []


class RunIn(BaseModel):
    task: str
    max_steps: int = 6
    temperature: float | None = None
    max_tokens: int | None = None
    effort: str | None = None


class RunOut(BaseModel):
    answer: str
    trace: list[dict]
    images: list[str]


class ProvidersOut(BaseModel):
    providers: dict[str, dict]
    default_models: dict[str, str]
