import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { PrimaryButton, Input, Card, Field, PageHeader, Badge } from "../components/ui";
import { IconKey } from "../components/icons";

interface ProviderKey { field: string; label: string; placeholder: string; isUrl?: boolean; hint: string; }

const PROVIDERS: ProviderKey[] = [
  { field: "OPENAI_API_KEY", label: "OpenAI API Key", placeholder: "sk-...", hint: "Serve per gpt-4o-mini, embedding e DALL·E." },
  { field: "ANTHROPIC_API_KEY", label: "Anthropic API Key", placeholder: "sk-ant-...", hint: "Per i modelli Claude." },
  { field: "GEMINI_API_KEY", label: "Google Gemini API Key", placeholder: "AIza...", hint: "Per i modelli Gemini." },
  { field: "OLLAMA_BASE_URL", label: "Ollama Base URL (locale)", placeholder: "http://localhost:11434/v1", isUrl: true, hint: "Nessuna chiave: Ollama deve essere in esecuzione (ollama serve)." },
  { field: "OLLAMA_API_KEY", label: "Ollama API Key", placeholder: "ollama", hint: "Valore fittizio per il client (di default: ollama)." },
];

export default function SettingsPage() {
  const { keysStatus, refreshKeys } = useAuth();
  const [keys, setKeys] = useState<Record<string, string>>({});
  const [form, setForm] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = () => api.get<{ keys: Record<string, string> }>("/settings/keys").then((r) => setKeys(r.keys));
  useEffect(() => { load(); }, []);

  const save = async () => {
    setMsg(null);
    const body: Record<string, string> = {};
    PROVIDERS.forEach((p) => { if (form[p.field] !== undefined && form[p.field] !== "") body[p.field] = form[p.field]; });
    if (Object.keys(body).length === 0) { setMsg({ ok: false, text: "Nessun valore inserito." }); return; }
    try {
      const r = await api.post<{ updated: string[] }>("/settings/keys", body);
      setMsg({ ok: true, text: `Salvato nel file .env: ${r.updated.join(", ")}` });
      setForm({});
      await Promise.all([load(), refreshKeys()]);
    } catch (e: any) { setMsg({ ok: false, text: e.message }); }
  };

  const configured = (field: string) => {
    if (field === "OLLAMA_BASE_URL") return keysStatus?.ollama.configured;
    if (field === "OLLAMA_API_KEY") return true;
    return (keysStatus as any)?.[field.replace("_API_KEY", "").toLowerCase()]?.configured;
  };

  return (
    <div>
      <PageHeader title="Impostazioni" subtitle="Chiavi API salvate nel file .env dal backend. Mai committate. Dopo il salvataggio i provider diventano immediatamente utilizzabili." icon={<IconKey />} />

      <div className="grid grid-cols-2 gap-4 mb-6">
        {[
          { name: "OpenAI", on: keysStatus?.openai.configured },
          { name: "Anthropic", on: keysStatus?.anthropic.configured },
          { name: "Gemini", on: keysStatus?.gemini.configured },
          { name: "Ollama (locale)", on: keysStatus?.ollama.configured },
        ].map((p) => (
          <Card key={p.name}>
            <div className="flex items-center justify-between">
              <div className="text-sm font-medium text-slate-200">{p.name}</div>
              <Badge tone={p.on ? "green" : "red"}>{p.on ? "Configurato" : "Non configurato"}</Badge>
            </div>
          </Card>
        ))}
      </div>

      <Card title="Chiavi API">
        <div className="space-y-5">
          {PROVIDERS.map((p) => (
            <Field key={p.field} label={p.label} hint={p.hint}>
              <div className="flex items-center gap-2">
                <div className="flex-1 relative">
                  <Input type={p.isUrl ? "text" : "password"} value={form[p.field] ?? ""} onChange={(e) => setForm({ ...form, [p.field]: e.target.value })} placeholder={p.placeholder} />
                </div>
                <Badge tone={keys[p.field] ? "slate" : "red"}>
                  {keys[p.field] ? `attuale: ${keys[p.field]}` : "vuoto"}
                </Badge>
              </div>
            </Field>
          ))}
        </div>

        <div className="flex items-center gap-3 mt-2">
          <PrimaryButton onClick={save}>Salva nel .env</PrimaryButton>
          {msg && <span className={`text-sm ${msg.ok ? "text-emerald-400" : "text-rose-400"}`}>{msg.text}</span>}
        </div>
      </Card>
    </div>
  );
}
