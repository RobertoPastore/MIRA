# Formati di output

`outputs/renderer.py` converte una risposta nei formati della richiesta:
testo, md, docx, pptx, immagine.

| Formato | Funzione | Libreria |
|---|---|---|
| `text` | `render_text` | — |
| `md` | `render_markdown` | — |
| `docx` | `render_docx` | `python-docx` |
| `pptx` | `render_pptx` | `python-pptx` |
| `image` | `render_image` | LLM image gen (OpenAI `dall-e-3` / Gemini) |

## API
- `POST /outputs/render` — `{ content, format, provider, model, image_prompt }`
  → file binario (download con `Content-Disposition`).

Le immagini generate dagli agenti (tool `generate_image`) sono servite anche da
`/static/images/{file}` (montato in `main.py`).
