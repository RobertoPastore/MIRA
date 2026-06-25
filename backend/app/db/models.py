"""Modelli ORM (SQLAlchemy) per la persistenza su MySQL.

Tabelle:
- users: single-user (registrazione libera, poi login JWT).
- agents: configurazione agenti (modello, parametri, istruzioni, linking).
- tools: funzioni personalizzate associate a un agente.
- rags / rag_documents: Knowledge Base e documenti caricati.
- skills: skill generate da linguaggio naturale.
- connectors: connettori MCP online.
- sandbox_runs: esecuzioni di test.
"""
from __future__ import annotations

from datetime import datetime
from sqlalchemy import (
    Column, Integer, String, Text, Boolean, DateTime, ForeignKey, JSON,
)
from sqlalchemy.orm import relationship

from app.db import Base


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, autoincrement=True)
    username = Column(String(64), unique=True, nullable=False, index=True)
    email = Column(String(128), unique=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    agents = relationship("Agent", back_populates="user", cascade="all, delete-orphan")
    rags = relationship("Rag", back_populates="user", cascade="all, delete-orphan")
    skills = relationship("Skill", back_populates="user", cascade="all, delete-orphan")
    connectors = relationship("Connector", back_populates="user", cascade="all, delete-orphan")


class Agent(Base):
    __tablename__ = "agents"
    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(128), nullable=False)
    instructions = Column(Text, default="")
    # provider: openai | ollama | anthropic | gemini
    model_provider = Column(String(32), default="openai")
    model_name = Column(String(64), default="gpt-4o-mini")
    temperature = Column(String(16), default="0.7")  # float come stringa per portabilità
    max_tokens = Column(Integer, default=1024)
    effort = Column(String(16), default="")  # effort qualora presente (es. reasoning)
    image_gen_enabled = Column(Boolean, default=False)
    web_search_enabled = Column(Boolean, default=False)
    code_enabled = Column(Boolean, default=False)
    premium_search_enabled = Column(Boolean, default=False)
    # RAG collegato: id del RAG usato come search_kb (null = nessuno).
    rag_id = Column(Integer, ForeignKey("rags.id", ondelete="SET NULL"), nullable=True)
    # linking multi-agente: lista di id agenti a cui può fare handoff
    linked_agent_ids = Column(JSON, default=list)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="agents")
    tools = relationship("Tool", back_populates="agent", cascade="all, delete-orphan")


class Tool(Base):
    __tablename__ = "tools"
    id = Column(Integer, primary_key=True, autoincrement=True)
    agent_id = Column(Integer, ForeignKey("agents.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(64), nullable=False)
    description = Column(Text, default="")
    schema_strict = Column(Boolean, default=False)
    parameters = Column(JSON, default=dict)  # JSON Schema dei parametri
    kind = Column(String(32), default="custom")  # custom | builtin | image_gen | web_search
    created_at = Column(DateTime, default=datetime.utcnow)

    agent = relationship("Agent", back_populates="tools")


class Rag(Base):
    __tablename__ = "rags"
    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(128), nullable=False)
    backend = Column(String(32), default="chroma")  # chroma | faiss | qdrant | numpy
    embedding_model = Column(String(64), default="text-embedding-3-small")
    persist_path = Column(String(255), default="")
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="rags")
    documents = relationship("RagDocument", back_populates="rag", cascade="all, delete-orphan")


class RagDocument(Base):
    __tablename__ = "rag_documents"
    id = Column(Integer, primary_key=True, autoincrement=True)
    rag_id = Column(Integer, ForeignKey("rags.id", ondelete="CASCADE"), nullable=False)
    content = Column(Text, nullable=False)
    # 'metadata' è riservato in SQLAlchemy declarative: usiamo 'meta'.
    meta = Column(JSON, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)

    rag = relationship("Rag", back_populates="documents")


class Skill(Base):
    __tablename__ = "skills"
    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(64), nullable=False)
    description = Column(Text, default="")
    parameters = Column(JSON, default=dict)  # JSON Schema generato dall'LLM
    natural_language_source = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="skills")


class Connector(Base):
    __tablename__ = "connectors"
    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(128), nullable=False)
    url = Column(String(512), nullable=False)  # endpoint MCP online (SSE/HTTP)
    transport = Column(String(16), default="sse")  # sse | http
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="connectors")


class SandboxRun(Base):
    __tablename__ = "sandbox_runs"
    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    agent_id = Column(Integer, nullable=True)
    input_text = Column(Text, default="")
    output_text = Column(Text, default="")
    trace = Column(JSON, default=list)  # log degli step dell'agent loop
    max_steps = Column(Integer, default=6)
    created_at = Column(DateTime, default=datetime.utcnow)
