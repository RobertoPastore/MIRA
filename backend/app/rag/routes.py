"""Rotte RAG: crea RAG, elenca, carica documenti, upload file, ricerca.

Permette all'utente di creare Knowledge Base scegliendo il backend vettoriale
(Chroma/FAISS/Qdrant/NumPy) direttamente in piattaforma.
Supporta upload di file PDF/txt con estrazione automatica del testo.
"""
from __future__ import annotations

import os
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session

from app.auth.deps import get_current_user
from app.config import DATA_DIR
from app.db import get_db
from app.db.models import User, Rag, RagDocument
from app.rag.backends import BACKENDS
from app.rag.retriever import get_retriever, reset_retriever, rag_persist_path
from app.rag.schemas import RagCreate, RagOut, RagDocIn, RagSearchIn, RagSearchOut, RagAskIn, RagAskOut
from app.core.llm_client import LLMClient
import json

router = APIRouter(prefix="/rags", tags=["rag"])

# Directory per i file caricati.
UPLOAD_DIR = DATA_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def _extract_text_from_pdf(data: bytes) -> str:
    """Estrae testo da un PDF usando PyPDF2 (import lazy)."""
    try:
        from PyPDF2 import PdfReader
        import io
        reader = PdfReader(io.BytesIO(data))
        texts = []
        for page in reader.pages:
            t = page.extract_text() or ""
            texts.append(t)
        return "\n\n".join(texts).strip()
    except Exception as e:
        return f"[Errore estrazione PDF: {e}]"


def _reindex(rag: Rag, db: Session) -> None:
    """Re-indicizza tutti i documenti di un RAG."""
    reset_retriever(rag.id)
    r = get_retriever(rag.id, rag.backend, rag.persist_path, rag.embedding_model)
    docs = [d.content for d in rag.documents]
    if docs:
        r.add(docs, ids=[f"d{d.id}" for d in rag.documents])


@router.get("/backends")
def list_backends():
    """Restituisce i backend RAG selezionabili in piattaforma."""
    return {"backends": list(BACKENDS.keys())}


@router.post("", response_model=RagOut)
def create_rag(body: RagCreate, db: Session = Depends(get_db),
               user: User = Depends(get_current_user)) -> RagOut:
    if body.backend not in BACKENDS:
        raise HTTPException(400, f"Backend non supportato. Disponibili: {list(BACKENDS.keys())}")
    rag = Rag(name=body.name, backend=body.backend, embedding_model=body.embedding_model,
              persist_path=rag_persist_path(0, body.backend), user_id=user.id)
    db.add(rag)
    db.commit()
    db.refresh(rag)
    rag.persist_path = rag_persist_path(rag.id, rag.backend)
    db.commit()
    db.refresh(rag)
    return RagOut(id=rag.id, name=rag.name, backend=rag.backend, embedding_model=rag.embedding_model)


@router.get("", response_model=list[RagOut])
def list_rags(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[RagOut]:
    rags = db.query(Rag).filter(Rag.user_id == user.id).all()
    return [RagOut(id=r.id, name=r.name, backend=r.backend, embedding_model=r.embedding_model) for r in rags]


@router.post("/{rag_id}/documents")
def add_documents(rag_id: int, body: RagDocIn, db: Session = Depends(get_db),
                  user: User = Depends(get_current_user)) -> dict:
    rag = db.get(Rag, rag_id)
    if not rag or rag.user_id != user.id:
        raise HTTPException(404, "RAG non trovato")
    doc = RagDocument(content=body.content, rag_id=rag.id,
                      meta={"source": "manual", "filename": None})
    db.add(doc)
    db.commit()
    db.refresh(doc)
    _reindex(rag, db)
    return {"id": doc.id, "indexed": True}


@router.post("/{rag_id}/upload")
async def upload_file(rag_id: int, file: UploadFile = File(...),
                      chunk_size: int = Form(512),
                      chunk_overlap: int = Form(50),
                      db: Session = Depends(get_db),
                      user: User = Depends(get_current_user)) -> dict:
    """Carica un file (PDF/txt/immagine), estrae il testo e lo indicizza nel RAG.

    Salva anche il file originale in data/uploads/ per l'anteprima.
    """
    rag = db.get(Rag, rag_id)
    if not rag or rag.user_id != user.id:
        raise HTTPException(404, "RAG non trovato")

    raw = await file.read()
    filename = file.filename or "documento"
    ext = Path(filename).suffix.lower()
    file_type = file.content_type or "application/octet-stream"
    file_size = len(raw)

    # Estrazione testo in base al tipo.
    if ext == ".pdf":
        text = _extract_text_from_pdf(raw)
    elif ext in (".txt", ".md", ".csv", ".json", ".py", ".js", ".ts"):
        text = raw.decode("utf-8", errors="replace")
    elif ext in (".png", ".jpg", ".jpeg", ".gif", ".webp"):
        text = f"[Immagine caricata: {filename}]"
    else:
        text = raw.decode("utf-8", errors="replace")

    if not text.strip():
        raise HTTPException(400, "Nessun testo estraibile dal file.")

    # Salva il file originale per anteprima.
    stored_name = f"{uuid.uuid4().hex}_{filename}"
    stored_path = UPLOAD_DIR / stored_name
    stored_path.write_bytes(raw)

    char_chunk_size = chunk_size * 4
    char_overlap = chunk_overlap * 4
    if char_chunk_size <= 0: char_chunk_size = 2048
    if char_overlap >= char_chunk_size: char_overlap = 0

    chunks = []
    if len(text) <= char_chunk_size:
        chunks = [text]
    else:
        start = 0
        while start < len(text):
            chunks.append(text[start:start + char_chunk_size])
            start += char_chunk_size - char_overlap

    first_doc_id = 0
    for i, c in enumerate(chunks):
        doc = RagDocument(
            content=c, rag_id=rag.id,
            meta={"filename": filename, "file_type": file_type, "file_size": file_size,
                  "stored_name": stored_name, "ext": ext, "chunk": i+1, "total_chunks": len(chunks)},
        )
        db.add(doc)
        db.commit()
        db.refresh(doc)
        if first_doc_id == 0:
            first_doc_id = doc.id

    _reindex(rag, db)
    return {"id": first_doc_id, "filename": filename, "indexed": True, "chars": len(text)}


@router.get("/{rag_id}/documents")
def list_documents(rag_id: int, db: Session = Depends(get_db),
                   user: User = Depends(get_current_user)) -> list[dict]:
    """Lista documenti di un RAG con metadata."""
    rag = db.get(Rag, rag_id)
    if not rag or rag.user_id != user.id:
        raise HTTPException(404, "RAG non trovato")
    out = []
    for d in rag.documents:
        meta = d.meta or {}
        out.append({
            "id": d.id, "content": d.content[:300], "filename": meta.get("filename"),
            "file_type": meta.get("file_type"), "file_size": meta.get("file_size"),
            "stored_name": meta.get("stored_name"), "ext": meta.get("ext"),
            "source": meta.get("source", "manual"), "created_at": str(d.created_at),
        })
    return out


@router.get("/{rag_id}/documents/{doc_id}")
def get_document(rag_id: int, doc_id: int, db: Session = Depends(get_db),
                 user: User = Depends(get_current_user)) -> dict:
    """Restituisce il contenuto completo di un documento."""
    rag = db.get(Rag, rag_id)
    if not rag or rag.user_id != user.id:
        raise HTTPException(404, "RAG non trovato")
    d = db.get(RagDocument, doc_id)
    if not d or d.rag_id != rag_id:
        raise HTTPException(404, "Documento non trovato")
    meta = d.meta or {}
    return {"id": d.id, "content": d.content, "filename": meta.get("filename"),
            "file_type": meta.get("file_type"), "file_size": meta.get("file_size"),
            "stored_name": meta.get("stored_name"), "ext": meta.get("ext"),
            "source": meta.get("source", "manual"), "created_at": str(d.created_at)}


@router.delete("/{rag_id}/documents/{doc_id}")
def delete_document(rag_id: int, doc_id: int, db: Session = Depends(get_db),
                    user: User = Depends(get_current_user)) -> dict:
    """Elimina un documento da un RAG."""
    rag = db.get(Rag, rag_id)
    if not rag or rag.user_id != user.id:
        raise HTTPException(404, "RAG non trovato")
    d = db.get(RagDocument, doc_id)
    if not d or d.rag_id != rag_id:
        raise HTTPException(404, "Documento non trovato")
    # Elimina il file fisico se esiste.
    meta = d.meta or {}
    stored = meta.get("stored_name")
    if stored:
        p = UPLOAD_DIR / stored
        if p.exists():
            p.unlink()
    db.delete(d)
    db.commit()
    _reindex(rag, db)
    return {"deleted": True}


@router.post("/{rag_id}/search", response_model=RagSearchOut)
def search_rag(rag_id: int, body: RagSearchIn, db: Session = Depends(get_db),
               user: User = Depends(get_current_user)) -> RagSearchOut:
    rag = db.get(Rag, rag_id)
    if not rag or rag.user_id != user.id:
        raise HTTPException(404, "RAG non trovato")
    r = get_retriever(rag.id, rag.backend, rag.persist_path, rag.embedding_model)
    # Se la cache è vuota ma ci sono documenti nel DB, indicizza.
    if hasattr(r.backend, "_docs") and not r.backend._docs:
        docs = [d.content for d in rag.documents]
        if docs:
            r.add(docs, ids=[f"d{d.id}" for d in rag.documents])
    raw = r.search_kb(body.query, k=body.k)
    return RagSearchOut(documents=json.loads(raw))


@router.post("/{rag_id}/ask", response_model=RagAskOut)
def ask_rag(rag_id: int, body: RagAskIn, db: Session = Depends(get_db),
            user: User = Depends(get_current_user)) -> RagAskOut:
    rag = db.get(Rag, rag_id)
    if not rag or rag.user_id != user.id:
        raise HTTPException(404, "RAG non trovato")
    
    r = get_retriever(rag.id, rag.backend, rag.persist_path, rag.embedding_model)
    if hasattr(r.backend, "_docs") and not r.backend._docs:
        docs = [d.content for d in rag.documents]
        if docs:
            r.add(docs, ids=[f"d{d.id}" for d in rag.documents])
            
    raw = r.search_kb(body.query, k=body.k)
    documents = json.loads(raw)
    
    document_names = []
    for doc_text in documents:
        matched = "Sconosciuto"
        for db_doc in rag.documents:
            if db_doc.content == doc_text:
                meta = db_doc.meta or {}
                fname = meta.get("filename", "Sconosciuto")
                chunk = meta.get("chunk", 1)
                total = meta.get("total_chunks", 1)
                matched = f"{fname} (Chunk {chunk}/{total})" if total > 1 else fname
                break
        document_names.append(matched)
    
    context_parts = []
    for doc_text, doc_name in zip(documents, document_names):
        context_parts.append(f"--- Fonte: {doc_name} ---\n{doc_text}")
    context = "\n\n".join(context_parts)
    
    sys_prompt = (
        "Sei un assistente AI specializzato nel rispondere a domande basandoti ESCLUSIVAMENTE sui documenti forniti.\n"
        "Se la risposta non è presente nei documenti, rispondi che non hai abbastanza informazioni.\n"
        "REGOLA TASSATIVA: Alla fine della tua risposta testuale, devi SEMPRE aggiungere un blocco 'Fonti' elencando esplicitamente i nomi dei file da cui hai preso le informazioni (come indicati in '--- Fonte: ... ---'). Esempio:\nFonti:\n- nome_file.pdf\n\n"
        f"CONTESTO:\n{context}"
    )
    
    client = LLMClient()
    messages = [
        {"role": "system", "content": sys_prompt},
        {"role": "user", "content": body.query}
    ]
    
    res = client.chat(model="gpt-4o-mini", messages=messages)
    
    return RagAskOut(answer=res.content, documents=documents, document_names=document_names)
