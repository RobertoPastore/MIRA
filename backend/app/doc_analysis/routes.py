"""Rotte Analisi Documento.

Permette di caricare un PDF, ottenere le pagine renderizzate (anteprima) e gli
elementi con riquadri di delimitazione, e lanciare l'analisi tramite un agente
scelto dall'utente (riusando l'agent loop esistente) con formato di risposta
configurabile.
"""
from __future__ import annotations

import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Response
from sqlalchemy.orm import Session

from app.auth.deps import get_current_user
from app.config import DATA_DIR
from app.db import get_db
from app.db.models import User, Agent
from app.doc_analysis import extractor
from app.doc_analysis.schemas import AnalyzeIn, AnalyzeOut, BoundingBox

router = APIRouter(prefix="/doc-analysis", tags=["doc-analysis"])

# Directory per i PDF caricati e le pagine renderizzate.
DOC_DIR = DATA_DIR / "doc_analysis"
DOC_DIR.mkdir(parents=True, exist_ok=True)


# ---- Formato della risposta: prompt per l'agente ----

FORMAT_PROMPTS: dict[str, str] = {
    "builder_visuale": (
        "Costruisci una rappresentazione visuale strutturata del documento: usa "
        "blocchi Markdown annotati (titoli, sezioni, elenchi, tabelle) che "
        "rispecchino la struttura visiva del documento d'origine. Indica per ogni "
        "blocco la pagina di appartenenza."
    ),
    "codice": (
        "Estrai dal documento TUTTO il codice presente, preservando linguaggio e "
        "struttura. Restituisci ogni blocco in un apposito blocco di codice "
        "Markdown (```linguaggio ... ```). Se non c'è codice, dichiaralo."
    ),
    "dati_strutturati": (
        "Estrai i dati dal documento e restituisci ESCLUSIVAMENTE un oggetto JSON "
        "valido e ben strutturato (niente testo prima o dopo). Usa chiavi chiare "
        "e nidificazione quando appropriato."
    ),
    "risposta_elenco": (
        "Restituisci un elenco puntato sintetico degli elementi principali del "
        "documento, raggruppati per tema. Una voce per riga, con prefisso '- '."
    ),
    "classificazione": (
        "Classifica il documento: restituisci tipo documento, categoria, argomento "
        "principale, lingua e una lista di tag. Per ogni voce indica un punteggio "
        "di confidenza (0-1)."
    ),
    "risposta_semplice": (
        "Restituisci una risposta testuale semplice e sintetica che riassuma il "
        "contenuto del documento."
    ),
    "estrazione_identita": (
        "Estrai dal documento le entità identificate, raggruppandole per tipo: "
        "Persone, Organizzazioni, Luoghi, Date, IBAN, Codici fiscali, Email, "
        "Telefoni, Altri codici. Per ogni entità indica anche la pagina in cui "
        "compare. Se un tipo non è presente, omettilo."
    ),
}


def _doc_path(file_id: str) -> Path:
    """Percorso del PDF dato il file_id."""
    return DOC_DIR / f"{file_id}.pdf"


@router.post("/upload")
async def upload_pdf(file: UploadFile = File(...),
                     user: User = Depends(get_current_user)) -> dict:
    """Carica un PDF, lo salva e restituisce file_id + numero di pagine."""
    raw = await file.read()
    filename = file.filename or "documento.pdf"
    ext = Path(filename).suffix.lower()
    if ext != ".pdf":
        raise HTTPException(400, "Solo file PDF supportati per l'Analisi Documento.")
    if not raw:
        raise HTTPException(400, "File vuoto.")

    file_id = uuid.uuid4().hex[:12]
    path = _doc_path(file_id)
    path.write_bytes(raw)

    try:
        total = extractor.page_count(path)
    except Exception as e:
        path.unlink(missing_ok=True)
        raise HTTPException(400, f"PDF non valido: {e}")

    if total == 0:
        path.unlink(missing_ok=True)
        raise HTTPException(400, "Il PDF non contiene pagine.")

    return {
        "file_id": file_id,
        "filename": filename,
        "page_count": total,
        "file_size": len(raw),
    }


@router.get("/{file_id}/page/{page_num}/image")
def get_page_image(file_id: str, page_num: int,
                   user: User = Depends(get_current_user)) -> Response:
    """Renderizza una pagina del PDF in PNG (anteprima nel frontend)."""
    path = _doc_path(file_id)
    if not path.exists():
        raise HTTPException(404, "Documento non trovato")
    try:
        png = extractor.render_page_png(path, page_num)
    except Exception as e:
        raise HTTPException(400, f"Errore rendering pagina: {e}")
    return Response(content=png, media_type="image/png")


@router.get("/{file_id}/page/{page_num}/elements")
def get_page_elements(file_id: str, page_num: int,
                      extract_images: bool = True,
                      extract_headers: bool = True,
                      extract_footers: bool = True,
                      extract_tables: bool = True,
                      user: User = Depends(get_current_user)) -> list[dict]:
    """Restituisce gli elementi di una pagina con i riquadri di delimitazione."""
    path = _doc_path(file_id)
    if not path.exists():
        raise HTTPException(404, "Documento non trovato")
    boxes = extractor.extract_elements(
        path, page_num,
        extract_images=extract_images,
        extract_headers=extract_headers,
        extract_footers=extract_footers,
        extract_tables=extract_tables,
    )
    return [b.model_dump() for b in boxes]


@router.post("/{file_id}/analyze", response_model=AnalyzeOut)
def analyze(file_id: str, body: AnalyzeIn,
            db: Session = Depends(get_db),
            user: User = Depends(get_current_user)) -> AnalyzeOut:
    """Esegue l'analisi del documento con l'agente scelto dall'utente."""
    path = _doc_path(file_id)
    if not path.exists():
        raise HTTPException(404, "Documento non trovato")

    agent = db.get(Agent, body.agent_id)
    if not agent or agent.user_id != user.id:
        raise HTTPException(404, "Agente non trovato")

    total = extractor.page_count(path)
    page_nums = extractor.parse_page_range(body.pages, total)
    if not page_nums:
        raise HTTPException(400, "Nessuna pagina valida selezionata.")

    # 1) Estrai testo delle pagine selezionate per il prompt.
    texts = extractor.extract_text(path, page_nums)

    # 2) Estrai riquadri di delimitazione fisici (pdfplumber).
    boxes: list[BoundingBox] = []
    if body.extract_bounding_boxes:
        for n in page_nums:
            boxes.extend(extractor.extract_elements(
                path, n,
                extract_images=body.extract_images,
                extract_headers=body.extract_headers,
                extract_footers=body.extract_footers,
                extract_tables=(body.tables != "nessuno"),
            ))

    # 3) Costruisci il task per l'agente: testo + istruzioni di formato.
    fmt_prompt = FORMAT_PROMPTS.get(body.response_format, FORMAT_PROMPTS["risposta_semplice"])

    pages_block = []
    for n in page_nums:
        txt = texts.get(n, "").strip()
        pages_block.append(f"--- Pagina {n} ---\n{txt}")
    document_text = "\n\n".join(pages_block)

    extraction_hints: list[str] = []
    if body.extract_images:
        extraction_hints.append("immagini")
    if body.extract_headers:
        extraction_hints.append("intestazioni")
    if body.extract_footers:
        extraction_hints.append("piè di pagina")
    hints = ", ".join(extraction_hints) if extraction_hints else "nessuno"

    table_hint = ""
    if body.tables == "markdown_inline":
        table_hint = ("Se individui tabelle nel documento, restituiscile in "
                      "formato Markdown (inline). ")
    conf_hint = ""
    if body.confidence_scores != "nessuno":
        conf_hint = ("Per ogni elemento estratto, indica un punteggio di "
                     "confidenza (0-1). ")

    task = (
        f"Analizza il seguente documento PDF estratto per pagine.\n"
        f"Elementi da considerare: {hints}.\n"
        f"{table_hint}{conf_hint}"
        f"Formato di risposta richiesto: {fmt_prompt}\n\n"
        f"DOCUMENTO:\n{document_text}\n\n"
        f"Rispondi secondo il formato richiesto."
    )

    # 4) Esegui l'agent loop (riuso di app.agents.loop.agent).
    from app.agents.loop import agent as run_agent
    try:
        result = run_agent(
            task=task, agent_obj=agent, db=db, max_steps=body.max_steps,
            temperature=float(agent.temperature or 0.7),
            max_tokens=agent.max_tokens or 1024,
            effort=agent.effort or "",
        )
    except Exception as e:
        raise HTTPException(400, f"Errore esecuzione agente: {e}")

    # 5) Salva l'esecuzione nello storico (come le altre run).
    try:
        from app.db.models import SandboxRun
        db.add(SandboxRun(user_id=user.id, agent_id=agent.id,
                          input_text=f"[Analisi documento {file_id}] {body.response_format}",
                          output_text=result["answer"], trace=result["trace"],
                          max_steps=body.max_steps))
        db.commit()
    except Exception:
        pass

    return AnalyzeOut(
        answer=result["answer"],
        trace=result.get("trace", []),
        images=result.get("images", []),
        boxes=boxes,
        extracted_images=[],
        pages_analyzed=page_nums,
    )
