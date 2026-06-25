import { useState } from "react";
import { api } from "../lib/api";
import { PrimaryButton, Textarea, Card, Field, PageHeader, Badge } from "../components/ui";
import { IconFile } from "../components/icons";

const FORMATS = [
  { id: "text", label: "Testo", desc: "TXT" },
  { id: "md", label: "Markdown", desc: "MD" },
  { id: "docx", label: "Word", desc: "DOCX" },
  { id: "pptx", label: "PowerPoint", desc: "PPTX" },
  { id: "image", label: "Immagine", desc: "PNG" },
];

export default function OutputsPage() {
  const [content, setContent] = useState("# Titolo esempio\n\nParagrafo di testo esportabile in più formati.");
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const download = async (format: string) => {
    setBusy(format);
    try {
      const blob = await api.postBlob("/outputs/render", { content, format, provider: "openai", image_prompt: prompt });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url;
      a.download = `output.${format === "image" ? "png" : format === "md" ? "md" : format}`;
      a.click(); URL.revokeObjectURL(url);
    } catch (e: any) { alert(e.message); }
    setBusy(null);
  };

  return (
    <div>
      <PageHeader title="Output" subtitle="Esporta una risposta nei formati richiesti: testo, markdown, docx, pptx, immagine." icon={<IconFile />} />
      <div className="grid grid-cols-[1fr_300px] gap-5">
        <Card title="Contenuto">
          <Field label="Testo da esportare"><Textarea rows={10} value={content} onChange={(e) => setContent(e.target.value)} /></Field>
          <Field label="Prompt immagine (solo formato image)" hint="Per image gen: descrivi l'immagine da generare."><Textarea rows={2} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="es. diagramma di flusso del processo di escalation" /></Field>
        </Card>
        <Card title="Formati">
          <div className="space-y-2">
            {FORMATS.map((f) => (
              <button key={f.id} onClick={() => download(f.id)} disabled={busy !== null}
                className="w-full flex items-center justify-between p-3 rounded-lg border border-slate-800 hover:border-emerald-500/40 hover:bg-emerald-500/10 transition disabled:opacity-40">
                <div className="text-left"><div className="text-sm font-medium text-slate-100">{f.label}</div><div className="text-xs text-slate-500">{f.desc}</div></div>
                {busy === f.id ? <Badge tone="amber">…</Badge> : <Badge tone="indigo">download</Badge>}
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-500 mt-3">Image gen richiede una chiave OpenAI (DALL·E) configurata in Impostazioni.</p>
        </Card>
      </div>
    </div>
  );
}
