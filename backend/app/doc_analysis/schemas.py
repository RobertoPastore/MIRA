"""Schema Pydantic per l'Analisi Documento."""
from __future__ import annotations

from pydantic import BaseModel


class AnalyzeIn(BaseModel):
    """Parametri per l'esecuzione dell'analisi di un documento."""
    agent_id: int
    # Formato della risposta: builder_visuale | codice | dati_strutturati |
    # risposta_elenco | classificazione | risposta_semplice | estrazione_identita
    response_format: str = "risposta_semplice"
    # Pagine da analizzare (es. "1-4,8"). Vuoto = tutte.
    pages: str = ""
    # Estrai: immagini / intestazione / piè di pagina
    extract_images: bool = True
    extract_headers: bool = True
    extract_footers: bool = True
    # Estrai riquadri di delimitazione
    extract_bounding_boxes: bool = True
    # Estrai tabelle (markdown_inline | nessuno)
    tables: str = "markdown_inline"
    # Annota immagini
    annotate_images: bool = False
    # Punteggi di confidenza (nessuno | basso | medio | alto)
    confidence_scores: str = "nessuno"
    # Limite step agent loop
    max_steps: int = 6


class BoundingBox(BaseModel):
    """Riquadro di delimitazione di un elemento del documento.

    Coordinate normalizzate (0-1) rispetto alla pagina, così il frontend può
    sovrapporle all'immagine renderizzata indipendentemente dalle dimensioni.
    """
    page: int
    type: str  # text | image | date | header | footer | table | entity | code
    label: str = ""
    content: str = ""
    x: float  # 0..1 (frzione larghezza pagina)
    y: float  # 0..1
    w: float  # 0..1
    h: float  # 0..1
    confidence: float | None = None


class AnalyzeOut(BaseModel):
    answer: str
    trace: list[dict] = []
    images: list[str] = []
    boxes: list[BoundingBox] = []
    extracted_images: list[str] = []
    pages_analyzed: list[int] = []
