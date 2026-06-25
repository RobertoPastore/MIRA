"""Renderer output multi-formato (richiesta.md: "formato: testo, immagine, md, pptx, docx").

Converte una risposta testuale (e immagini eventuali) nei formati richiesti.
Restituisce bytes + mimetype + filename.
"""
from __future__ import annotations

import io
from pathlib import Path

from app.config import DATA_DIR


def render_text(content: str) -> tuple[bytes, str, str]:
    return content.encode("utf-8"), "text/plain", "output.txt"


def render_markdown(content: str) -> tuple[bytes, str, str]:
    return content.encode("utf-8"), "text/markdown", "output.md"


def render_docx(content: str) -> tuple[bytes, str, str]:
    """Esporta la risposta in DOCX via python-docx."""
    from docx import Document
    doc = Document()
    # Split per righe vuote: paragrafi semplici.
    for para in (content or "").split("\n"):
        doc.add_paragraph(para)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue(), "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "output.docx"


def render_pptx(content: str) -> tuple[bytes, str, str]:
    """Esporta la risposta in PPTX via python-pptx (una slide con il testo)."""
    from pptx import Presentation
    prs = Presentation()
    slide = prs.slides.add_slide(prs.slide_layouts[1])  # layout Title + Content
    # Titolo: prime 8 parole; corpo: testo intero.
    title = " ".join((content or "").split()[:8]) or "Output"
    slide.shapes.title.text = title
    body = slide.placeholders[1]
    tf = body.text_frame
    for i, line in enumerate((content or "").split("\n")):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.text = line
    buf = io.BytesIO()
    prs.save(buf)
    return buf.getvalue(), "application/vnd.openxmlformats-officedocument.presentationml.presentation", "output.pptx"


def render_image(prompt: str, provider: str, model: str) -> tuple[bytes, str, str]:
    """Genera un'immagine dal prompt (delega al LLM client)."""
    from app.core.llm_client import LLMClient, supports
    if not supports(provider, "image_gen"):
        raise RuntimeError(f"Il provider {provider} non supporta la generazione di immagini.")
    cli = LLMClient(provider=provider)
    data = cli.generate_image(prompt, model=model or "dall-e-3")
    return data, "image/png", "output.png"


def render(content: str, fmt: str, provider: str = "openai", model: str = "dall-e-3",
           image_prompt: str | None = None) -> tuple[bytes, str, str]:
    """Dispatcher di formato: fmt in {text, md, docx, pptx, image}."""
    fmt = (fmt or "text").lower()
    if fmt == "text":
        return render_text(content)
    if fmt == "md":
        return render_markdown(content)
    if fmt == "docx":
        return render_docx(content)
    if fmt == "pptx":
        return render_pptx(content)
    if fmt == "image":
        return render_image(image_prompt or content, provider, model)
    raise ValueError(f"Formato non supportato: {fmt}")
