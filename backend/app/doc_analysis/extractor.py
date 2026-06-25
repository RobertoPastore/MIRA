"""Estrattore PDF: testo + posizioni (pdfplumber) e rendering pagine (PyMuPDF).

Fornisce:
- render_page_png(path, page_num, dpi) -> bytes PNG (anteprima nel frontend)
- extract_elements(path, page_num, options) -> lista di BoundingBox
- extract_text(path, page_nums) -> testo per pagina (per il prompt all'agente)

Le coordinate vengono normalizzate (0..1) rispetto alla dimensione della pagina,
così il frontend può sovrapporre i riquadri all'immagine renderizzata a qualsiasi
scala.
"""
from __future__ import annotations

import re
from pathlib import Path

from app.doc_analysis.schemas import BoundingBox


# Regex per categorizzazione euristica del testo.
DATE_RE = re.compile(
    r"\b("
    r"\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}"  # 01/02/2024, 1-2-24
    r"|\d{4}[/.-]\d{1,2}[/.-]\d{1,2}"  # 2024-01-02
    r"|\b(?:lun|mar|mer|gio|ven|sab|dom)[a-z]*\b"  # giorni IT
    r"|\b(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|"
    r"settembre|ottobre|novembre|dicembre)\b"  # mesi IT
    r"|\b(?:January|February|March|April|May|June|July|August|September|"
    r"October|November|December)\b"  # mesi EN
    r")",
    re.IGNORECASE,
)
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
PHONE_RE = re.compile(r"(?:\+?\d[\d\s().-]{7,}\d)")
IBAN_RE = re.compile(r"\b[A-Z]{2}\d{2}[A-Z0-9]{10,30}\b")
CF_RE = re.compile(r"\b[A-Z]{6}\d{2}[A-Z]\d{2}[A-Z]\d{3}[A-Z]\b")
CODE_RE = re.compile(r"(?:^|\s)(def |function |import |from |class |const |var |let |public |private |#include )")


def _open_plumber(path: Path):
    """Apre il PDF con pdfplumber (import lazy)."""
    import pdfplumber
    return pdfplumber.open(str(path))


def page_count(path: Path) -> int:
    """Restituisce il numero di pagine del PDF."""
    with _open_plumber(path) as pdf:
        return len(pdf.pages)


def render_page_png(path: Path, page_num: int, dpi: int = 130) -> bytes:
    """Renderizza la pagina (1-indexed) in PNG usando PyMuPDF (fitz).

    PyMuPDF non dipende da poppler, quindi funziona out-of-the-box su Windows.
    """
    import fitz  # PyMuPDF
    doc = fitz.open(str(path))
    try:
        idx = max(0, min(page_num - 1, len(doc) - 1))
        page = doc[idx]
        # zoom per ottenere un'immagine leggibile.
        zoom = dpi / 72.0
        mat = fitz.Matrix(zoom, zoom)
        pix = page.get_pixmap(matrix=mat, alpha=False)
        return pix.tobytes("png")
    finally:
        doc.close()


def _norm(box, w: float, h: float) -> tuple[float, float, float, float]:
    """Normalizza un rettangolo (x0, y0, x1, y1) in coordinate 0..1."""
    x0, y0, x1, y1 = box
    return (
        max(0.0, min(1.0, x0 / w)),
        max(0.0, min(1.0, y0 / h)),
        max(0.0, min(1.0, (x1 - x0) / w)),
        max(0.0, min(1.0, (y1 - y0) / h)),
    )


def _classify_text(text: str) -> str:
    """Categorizza un blocco di testo in base al contenuto."""
    if DATE_RE.search(text):
        return "date"
    if EMAIL_RE.search(text) or PHONE_RE.search(text) or IBAN_RE.search(text) or CF_RE.search(text):
        return "entity"
    if CODE_RE.search(text):
        return "code"
    return "text"


def extract_elements(
    path: Path,
    page_num: int,
    extract_images: bool = True,
    extract_headers: bool = True,
    extract_footers: bool = True,
    extract_tables: bool = True,
) -> list[BoundingBox]:
    """Estrae gli elementi di una pagina con i rispettivi riquadri di delimitazione.

    Usa pdfplumber per parole/righe/immagini/tabelle con posizione. Categorizza
    heuristicamente il testo (testo, data, entità, codice) e divide
    intestazione (alto) / piè di pagina (basso) / corpo.
    """
    boxes: list[BoundingBox] = []
    with _open_plumber(path) as pdf:
        if page_num < 1 or page_num > len(pdf.pages):
            return boxes
        page = pdf.pages[page_num - 1]
        pw = float(page.width)
        ph = float(page.height)

        # 1) Immagini / oggetti grafici.
        if extract_images:
            for img in (page.images or []):
                x, y, w, h = _norm((img["x0"], img["y0"], img["x1"], img["y1"]), pw, ph)
                boxes.append(BoundingBox(
                    page=page_num, type="image", label="Immagine",
                    x=x, y=y, w=w, h=h,
                ))

        # 2) Tabelle (se richiesto).
        if extract_tables:
            try:
                tables = page.find_tables()
                for t in tables:
                    x, y, w, h = _norm(t.bbox, pw, ph)
                    boxes.append(BoundingBox(
                        page=page_num, type="table", label="Tabella",
                        x=x, y=y, w=w, h=h,
                    ))
            except Exception:
                pass

        # 3) Testo: raggruppa per righe (words vicini su stessa y).
        words = page.extract_words(use_text_flow=True, keep_blank_chars=False) or []
        # Raggruppa words in righe per top vicina.
        words.sort(key=lambda w: (round(w["top"], 1), w["x0"]))
        lines: list[list[dict]] = []
        for w in words:
            placed = False
            for line in lines:
                if abs(line[0]["top"] - w["top"]) <= 3:
                    line.append(w)
                    placed = True
                    break
            if not placed:
                lines.append([w])

        header_band = ph * 0.10  # 10% alto = intestazione
        footer_band = ph * 0.90  # 10% basso = piè di pagina

        for line in lines:
            text = " ".join(str(w.get("text", "")) for w in line).strip()
            if not text:
                continue
            x0 = min(w["x0"] for w in line)
            y0 = min(w["top"] for w in line)
            x1 = max(w["x1"] for w in line)
            y1 = max(w["bottom"] for w in line)
            x, y, w, h = _norm((x0, y0, x1, y1), pw, ph)

            # Categorizza: header/footer prevalgono su date/entity se in banda.
            top_px = y0
            btype = _classify_text(text)
            if extract_headers and top_px <= header_band:
                btype = "header"
            elif extract_footers and y1 >= footer_band:
                btype = "footer"

            boxes.append(BoundingBox(
                page=page_num, type=btype, content=text,
                x=x, y=y, w=w, h=h,
            ))

    return boxes


def extract_text(path: Path, page_nums: list[int]) -> dict[int, str]:
    """Estrae il testo grezzo per le pagine selezionate (per il prompt all'agente)."""
    out: dict[int, str] = {}
    with _open_plumber(path) as pdf:
        for n in page_nums:
            if 1 <= n <= len(pdf.pages):
                page = pdf.pages[n - 1]
                txt = page.extract_text() or ""
                out[n] = txt
    return out


def parse_page_range(pages_str: str, total: int) -> list[int]:
    """Parse di un range pagine tipo '1-4,8' -> [1,2,3,4,8]. Vuoto = tutte."""
    s = (pages_str or "").strip()
    if not s:
        return list(range(1, total + 1))
    result: list[int] = []
    for part in s.split(","):
        part = part.strip()
        if not part:
            continue
        if "-" in part:
            try:
                a, b = part.split("-", 1)
                a, b = int(a), int(b)
                for i in range(a, b + 1):
                    if 1 <= i <= total:
                        result.append(i)
            except ValueError:
                continue
        else:
            try:
                i = int(part)
                if 1 <= i <= total:
                    result.append(i)
            except ValueError:
                continue
    # dedup preservando ordine
    seen: set[int] = set()
    uniq: list[int] = []
    for i in result:
        if i not in seen:
            seen.add(i)
            uniq.append(i)
    return uniq
