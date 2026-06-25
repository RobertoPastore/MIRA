import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { Agent, Providers, RunResult, Rag } from "../lib/types";
import { useAuth } from "../lib/auth";
import { Link } from "react-router-dom";

// Icone SVG inline (stroke 1.8, 18px) - stile playground
const ic = (p: React.SVGProps<SVGSVGElement>) => ({
  width: 18, height: 18, viewBox: "0 0 24 24", fill: "none",
  stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, ...p,
});
const ICode = (p: React.SVGProps<SVGSVGElement>) => <svg {...ic(p)}><path d="m8 6-6 6 6 6M16 6l6 6-6 6" /></svg>;
const IPlus = (p: React.SVGProps<SVGSVGElement>) => <svg {...ic(p)}><path d="M12 5v14M5 12h14" /></svg>;
const IHelp = (p: React.SVGProps<SVGSVGElement>) => <svg {...ic({ width: 14, height: 14, ...p })}><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2 0 1 1 3.5 2c-.6.3-1 .7-1 1.5v.5M12 17h.01" /></svg>;
const IChevron = (p: React.SVGProps<SVGSVGElement>) => <svg {...ic({ width: 16, height: 16, ...p })}><path d="m6 9 6 6 6-6" /></svg>;
const IClock = (p: React.SVGProps<SVGSVGElement>) => <svg {...ic({ width: 12, height: 12, ...p })}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
const ISend = (p: React.SVGProps<SVGSVGElement>) => <svg {...ic({ width: 20, height: 20, ...p })}><path d="M12 19V5M5 12l7-7 7 7" /></svg>;
const ICheck = (p: React.SVGProps<SVGSVGElement>) => <svg {...ic({ width: 16, height: 16, ...p })}><path d="M20 6 9 17l-5-5" /></svg>;
const IDots = (p: React.SVGProps<SVGSVGElement>) => <svg {...ic(p)}><circle cx="12" cy="5" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="12" cy="19" r="1" /></svg>;
const ITrash = (p: React.SVGProps<SVGSVGElement>) => <svg {...ic({ width: 16, height: 16, ...p })}><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /></svg>;
const IKey = (p: React.SVGProps<SVGSVGElement>) => <svg {...ic({ width: 14, height: 14, ...p })}><circle cx="8" cy="15" r="4" /><path d="m11 12 9-9M16 7l2 2" /></svg>;

interface ChatMsg { role: "user" | "assistant"; content: string; images?: string[]; trace?: any[]; }

// Toggle button per strumenti integrati (stile dashed=inactive, solid=active)
function ToolToggle({ label, active, onClick, icon, full }: { label: string; active: boolean; onClick: () => void; icon: React.ReactNode; full?: boolean }) {
  return (
    <button onClick={onClick}
      className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-sm font-medium transition-colors ${
        full ? "w-full" : ""
      } ${
        active
          ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/50"
          : "border border-dashed border-slate-700 text-slate-500 hover:bg-slate-800/50"
      }`}>
      {icon}
      {label}
    </button>
  );
}

export default function AgentsPage() {
  const { keysStatus } = useAuth();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [prov, setProv] = useState<Providers | null>(null);
  const [rags, setRags] = useState<Rag[]>([]);
  const [sel, setSel] = useState<Agent | null>(null);
  const [showAgentList, setShowAgentList] = useState(false);

  // Config (sidebar)
  const [name, setName] = useState("");
  const [provider, setProvider] = useState("openai");
  const [model, setModel] = useState("gpt-4o-mini");
  const [temperature, setTemperature] = useState(0.7);
  const [maxTokens, setMaxTokens] = useState(2048);
  const [effort, setEffort] = useState("");
  const [imageGen, setImageGen] = useState(false);
  const [webSearch, setWebSearch] = useState(false);
  const [codeEnabled, setCodeEnabled] = useState(false);
  const [premiumSearch, setPremiumSearch] = useState(false);
  const [ragId, setRagId] = useState<number | null>(null);
  const [instructions, setInstructions] = useState("");
  const [responseFormat, setResponseFormat] = useState("text");
  const [dirty, setDirty] = useState(false);

  // Tool modal (Funzioni)
  const [showToolModal, setShowToolModal] = useState(false);
  const [toolName, setToolName] = useState("");
  const [toolDesc, setToolDesc] = useState("");
  const [toolStrict, setToolStrict] = useState(false);
  const [toolParams, setToolParams] = useState('{"type":"object","properties":{}}');
  const [showExamples, setShowExamples] = useState(false);

  const EXAMPLES = [
    { name: "get_weather", desc: "Ottieni il meteo attuale per una località", params: '{\n  "type": "object",\n  "properties": {\n    "location": {\n      "type": "string",\n      "description": "La città, es. San Francisco, CA"\n    }\n  },\n  "required": ["location"]\n}' },
    { name: "calcola_sconto", desc: "Calcola lo sconto dato prezzo e percentuale", params: '{\n  "type": "object",\n  "properties": {\n    "prezzo": {"type": "number", "description": "Prezzo originale"},\n    "percentuale": {"type": "number", "description": "Percentuale di sconto"}\n  },\n  "required": ["prezzo", "percentuale"]\n}' },
    { name: "invia_email", desc: "Invia un'email a un destinatario", params: '{\n  "type": "object",\n  "properties": {\n    "destinatario": {"type": "string", "description": "Indirizzo email"},\n    "oggetto": {"type": "string"},\n    "corpo": {"type": "string"}\n  },\n  "required": ["destinatario", "oggetto", "corpo"]\n}' },
    { name: "cerca_documento", desc: "Cerca un documento per parola chiave", params: '{\n  "type": "object",\n  "properties": {\n    "query": {"type": "string", "description": "Termini di ricerca"},\n    "limite": {"type": "integer", "description": "Numero massimo di risultati", "default": 5}\n  },\n  "required": ["query"]\n}' },
  ];

  // Chat
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [lastMetrics, setLastMetrics] = useState<{ steps: number; time: number } | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const load = () => { api.get<Agent[]>("/agents").then(setAgents); api.get<Rag[]>("/rags").then(setRags); };
  useEffect(() => { load(); api.get<Providers>("/agents/providers").then(setProv); }, []);
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, busy]);

  const providerReady = (p: string) => keysStatus ? (keysStatus as any)[p]?.configured : true;

  const fillForm = (a: Agent) => {
    setName(a.name); setProvider(a.model_provider); setModel(a.model_name);
    setTemperature(a.temperature); setMaxTokens(a.max_tokens); setEffort(a.effort);
    setImageGen(a.image_gen_enabled); setWebSearch(a.web_search_enabled);
    setCodeEnabled(a.code_enabled ?? false); setPremiumSearch(a.premium_search_enabled ?? false);
    setRagId(a.rag_id ?? null);
    setInstructions(a.instructions); setDirty(false);
  };

  const selectAgent = (a: Agent) => {
    setSel(a); fillForm(a); setMessages([]); setShowAgentList(false); setLastMetrics(null);
  };

  const newAgent = () => {
    setSel(null); setName(""); setProvider("openai"); setModel("gpt-4o-mini");
    setTemperature(0.7); setMaxTokens(2048); setEffort(""); setImageGen(false);
    setWebSearch(false); setCodeEnabled(false); setPremiumSearch(false);
    setRagId(null);
    setInstructions(""); setDirty(false); setMessages([]); setLastMetrics(null);
  };

  const onField = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setDirty(true); };

  const ensureAgent = async (): Promise<Agent | null> => {
    if (sel) {
      if (dirty) {
        await api.patch(`/agents/${sel.id}`, {
          name, instructions, model_provider: provider, model_name: model,
          temperature, max_tokens: maxTokens, effort,
          image_gen_enabled: imageGen, web_search_enabled: webSearch,
          code_enabled: codeEnabled, premium_search_enabled: premiumSearch,
          rag_id: ragId,
        });
        setDirty(false); load();
      }
      return sel;
    }
    if (!name.trim()) { alert("Dai un nome all'agente (sidebar) prima di chattare."); return null; }
    const a = await api.post<Agent>("/agents", {
      name, instructions, model_provider: provider, model_name: model,
      temperature, max_tokens: maxTokens, effort, image_gen_enabled: imageGen,
      web_search_enabled: webSearch, code_enabled: codeEnabled,
      premium_search_enabled: premiumSearch, rag_id: ragId, linked_agent_ids: [], tools: [],
    });
    await load(); setSel(a); setDirty(false);
    const updated = (await api.get<Agent[]>("/agents")).find((x) => x.id === a.id)!;
    setSel(updated); return updated;
  };

  const send = async () => {
    if (!input.trim() || busy) return;
    const text = input.trim();
    setInput("");
    setMessages((m) => [...m, { role: "user", content: text }]);
    setBusy(true);
    const t0 = performance.now();
    try {
      const a = await ensureAgent();
      if (!a) { setBusy(false); return; }
      const r = await api.post<RunResult>(`/agents/${a.id}/run`, { task: text });
      const dt = ((performance.now() - t0) / 1000).toFixed(2);
      setLastMetrics({ steps: r.trace.length, time: +dt });
      setMessages((m) => [...m, { role: "assistant", content: r.answer, images: r.images, trace: r.trace }]);
    } catch (e: any) {
      setMessages((m) => [...m, { role: "assistant", content: `Errore: ${e.message}` }]);
    }
    setBusy(false);
  };

  const del = async (id: number) => { await api.del(`/agents/${id}`); newAgent(); load(); };

  const delMsg = (i: number) => setMessages((m) => m.filter((_, idx) => idx !== i));

  const formats = ["text", "md", "docx", "pptx", "image"];
  const fmtLabel: Record<string, string> = { text: "Testo", md: "Markdown", docx: "Word", pptx: "PowerPoint", image: "Immagine" };

  const ready = providerReady(provider);

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* TopNavigation */}
      <header className="flex items-center justify-between px-6 py-3 glass-strong border-b border-white/5 shrink-0">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold text-white tracking-tight">Playground</h1>
          {sel && <span className="text-sm text-slate-500">— {sel.name}</span>}
        </div>
        <div className="flex items-center space-x-2">
          <button onClick={() => setShowAgentList((v) => !v)} className="flex items-center px-3 py-1.5 text-sm font-medium text-slate-300 bg-white/5 border border-white/10 rounded-md hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 transition-colors">
            <ICode className="mr-2 text-slate-500" /> Agenti
          </button>
          <button onClick={newAgent} className="mira-grad flex items-center px-3 py-1.5 text-sm font-semibold border border-transparent rounded-md transition-all hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#050507] focus:ring-emerald-500/40">
            <IPlus className="mr-1.5" /> Crea agente
          </button>
        </div>
      </header>

      {/* Dropdown lista agenti */}
      {showAgentList && (
        <div className="absolute right-6 top-14 z-30 w-64 glass-strong rounded-lg shadow-xl py-1 animate-fadein">
          <div className="px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b border-white/5">I tuoi agenti</div>
          {agents.length === 0 && <div className="px-3 py-3 text-sm text-slate-500">Nessun agente.</div>}
          {agents.map((a) => (
            <div key={a.id} className="flex items-center group">
              <button onClick={() => selectAgent(a)} className="flex-1 text-left px-3 py-2 hover:bg-slate-800 transition-colors">
                <div className="text-sm font-medium text-slate-100">{a.name}</div>
                <div className="text-xs text-slate-500">{a.model_provider}/{a.model_name}</div>
              </button>
              <button onClick={() => del(a.id)} className="px-2 py-2 text-slate-600 opacity-0 group-hover:opacity-100 hover:text-rose-400 transition"><ITrash /></button>
            </div>
          ))}
        </div>
      )}

      <main className="flex flex-1 overflow-hidden relative">
        {/* LeftSidebar */}
        <aside className="w-[400px] flex flex-col border-r border-slate-800 bg-slate-900/40 overflow-y-auto shrink-0">
          {/* Modello */}
          <section className="p-5 border-b border-slate-800">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center text-sm font-medium text-slate-400">Modello <IHelp className="ml-1.5 text-slate-600" /></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={provider} onChange={(e) => { onField(setProvider)(e.target.value); const dm = prov?.default_models[e.target.value]; if (dm) onField(setModel)(dm); }}
                className="px-3 py-2 text-sm mira-ring bg-white/5 border border-white/10 rounded-lg text-slate-100">
                <option value="openai">OpenAI</option>
                <option value="ollama">Ollama (locale)</option>
                <option value="anthropic">Anthropic</option>
                <option value="gemini">Gemini</option>
              </select>
              <input value={model} onChange={(e) => onField(setModel)(e.target.value)} className="px-3 py-2 text-sm mira-ring bg-white/5 border border-white/10 rounded-lg text-slate-100" />
            </div>
            {sel ? (
              <input value={name} onChange={(e) => onField(setName)(e.target.value)} placeholder="Nome agente" className="mt-2 w-full px-3 py-2 text-sm mira-ring bg-white/5 border border-white/10 rounded-lg text-slate-100" />
            ) : (
              <input value={name} onChange={(e) => onField(setName)(e.target.value)} placeholder="Nome nuovo agente" className="mt-2 w-full px-3 py-2 text-sm mira-ring bg-white/5 border border-white/10 rounded-lg text-slate-100" />
            )}
            <div className="flex items-center justify-between text-xs text-slate-500 mt-3 mb-2">
              <span>temperature</span>
              <span className="text-emerald-400 font-medium">{temperature}</span>
            </div>
            <input type="range" min="0" max="2" step="0.1" value={temperature} onChange={(e) => onField(setTemperature)(+e.target.value)} className="w-full accent-indigo-500" />
            <div className="flex items-center justify-between text-xs text-slate-500 mt-3 mb-2">
              <span>max_tokens</span>
              <span className="text-emerald-400 font-medium">{maxTokens}</span>
            </div>
            <input type="range" min="128" max="8192" step="128" value={maxTokens} onChange={(e) => onField(setMaxTokens)(+e.target.value)} className="w-full accent-indigo-500" />
            {!ready && (
              <Link to="/settings" className="mt-3 flex items-center gap-1.5 text-xs text-amber-400 hover:text-amber-300">
                <IKey /> Provider non configurato — apri Impostazioni
              </Link>
            )}
            {dirty && sel && (
              <div className="mt-3 flex items-center gap-2">
                <button onClick={() => ensureAgent()} className="mira-grad px-3 py-1.5 text-xs font-semibold rounded-md transition hover:brightness-110">Salva modifiche</button>
                <span className="text-xs text-amber-400">modifiche non salvate</span>
              </div>
            )}
          </section>

          {/* RAG collegato — search_kb */}
          <section className="p-5 border-b border-slate-800">
            <div className="flex items-center gap-1.5 text-sm font-medium text-slate-400 mb-3">
              Knowledge Base (RAG) <IHelp className="text-slate-600" />
            </div>
            <select value={ragId ?? ""} onChange={(e) => onField(setRagId)(e.target.value ? +e.target.value : null)}
              className="w-full px-3 py-2.5 text-sm mira-ring bg-white/5 border border-white/10 rounded-lg text-slate-100 transition">
              <option value="">Nessun RAG collegato</option>
              {rags.map((r) => (
                <option key={r.id} value={r.id}>{r.name} ({r.backend})</option>
              ))}
            </select>
            {ragId && (
              <div className="mt-2 text-xs text-slate-500">
                L'agente userà <span className="text-emerald-400">search_kb</span> per cercare in questo RAG.
                <br />Aggiornando i documenti del RAG, l'agente li vedrà automaticamente.
              </div>
            )}
          </section>

          {/* Funzionalità — nuovo design a blocchi */}
          {/* Strumenti integrati */}
          <section className="p-5 border-b border-slate-800">
            <div className="flex items-center gap-1.5 text-sm font-medium text-slate-400 mb-3">
              Strumenti integrati <IHelp className="text-slate-600" />
            </div>
            <div className="bg-slate-900/60 rounded-xl p-3 border border-slate-800">
              <div className="grid grid-cols-3 gap-2 mb-2">
                <ToolToggle label="Codice" active={codeEnabled} onClick={() => onField(setCodeEnabled)(!codeEnabled)} icon={
                  <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"><path d="M17.25 6.75 22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3-4.5 16.5" /></svg>
                } />
                <ToolToggle label="Immagine" active={imageGen} onClick={() => onField(setImageGen)(!imageGen)} icon={
                  <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"><path d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" /></svg>
                } />
                <ToolToggle label="Ricerca" active={webSearch} onClick={() => onField(setWebSearch)(!webSearch)} icon={
                  <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"><path d="M12 21a9.004 9.004 0 0 0 8.716-6.747M12 21a9.004 9.004 0 0 1-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 0 1 7.843 4.582M12 3a8.997 8.997 0 0 0-7.843 4.582m15.686 0A11.953 11.953 0 0 1 12 10.5c-2.998 0-5.74-1.1-7.843-2.918m15.686 0A8.959 8.959 0 0 1 21 12c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0 1 12 16.5c-3.162 0-6.133-.815-8.716-2.247m0 0A9.015 9.015 0 0 1 3 12c0-1.605.42-3.113 1.157-4.418" /></svg>
                } />
              </div>
              <ToolToggle label="Ricerca Premium" active={premiumSearch} onClick={() => onField(setPremiumSearch)(!premiumSearch)} full icon={
                <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"><path d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m5.231 13.481L15 17.25m-4.5-15H5.625c-.621 0-1.125.504-1.125 1.125v16.5c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Zm3.75 11.625a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z" /></svg>
              } />
            </div>
          </section>

          {/* Sforzo di ragionamento */}
          <section className="p-5 border-b border-slate-800">
            <div className="flex items-center gap-1.5 text-sm font-medium text-slate-400 mb-3">
              Sforzo di ragionamento <IHelp className="text-slate-600" />
            </div>
            <div className="bg-slate-900/60 rounded-xl p-2 border border-slate-800 flex gap-2">
              {[
                { id: "", label: "Nessuno" },
                { id: "low", label: "Basso" },
                { id: "medium", label: "Medio" },
                { id: "high", label: "Alto" },
              ].map((opt) => (
                <button key={opt.id} onClick={() => onField(setEffort)(opt.id)}
                  className={`flex-1 py-2.5 px-3 rounded-lg text-sm font-medium transition ${
                    effort === opt.id
                      ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/40"
                      : "text-slate-500 border border-dashed border-slate-700 hover:bg-slate-800/50"
                  }`}>
                  {opt.label}
                </button>
              ))}
            </div>
          </section>

          {/* Funzioni (custom tools) */}
          <section className="p-5 border-b border-slate-800">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5 text-sm font-medium text-slate-400">
                Funzioni <IHelp className="text-slate-600" />
              </div>
              <button onClick={() => setShowToolModal(true)}
                className="flex items-center gap-1 text-sm font-medium text-slate-300 hover:text-white transition-colors">
                <IPlus className="text-slate-500" /> Aggiungi
              </button>
            </div>
            {sel && sel.tools.length > 0 ? (
              <div className="space-y-1.5">
                {sel.tools.map((t) => (
                  <div key={t.id} className="flex items-center justify-between p-2.5 bg-slate-900/60 rounded-lg border border-slate-800">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-200 truncate">{t.name}</div>
                      <div className="text-xs text-slate-500 truncate">{t.description || "—"}</div>
                    </div>
                    <button onClick={async () => { if (!sel) return; await api.del(`/agents/${sel.id}/tools/${t.id}`); await load(); const updated = (await api.get<Agent[]>("/agents")).find((x) => x.id === sel.id); if (updated) { setSel(updated); fillForm(updated); } }}
                      className="text-slate-600 hover:text-rose-400 transition shrink-0 ml-2"><ITrash /></button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-slate-600 py-2">Nessuna funzione personalizzata.</div>
            )}
          </section>

          {/* Formato di risposta */}
          <section className="p-5 border-b border-slate-800">
            <div className="flex items-center text-sm font-medium text-slate-400 mb-3">Formato di risposta <IHelp className="ml-1.5 text-slate-600" /></div>
            <div className="flex flex-wrap gap-1.5">
              {formats.map((f) => (
                <button key={f} onClick={() => setResponseFormat(f)}
                  className={`px-3 py-1.5 text-sm rounded-md transition ${responseFormat === f ? "mira-grad text-black font-semibold" : "bg-white/5 text-slate-400 border border-white/10 hover:bg-white/10"}`}>
                  {fmtLabel[f]}
                </button>
              ))}
            </div>
          </section>

          {/* Istruzioni */}
          <section className="p-5 flex-1 flex flex-col min-h-0">
            <div className="flex items-center text-sm font-medium text-slate-400 mb-3">Istruzioni <IHelp className="ml-1.5 text-slate-600" /></div>
            <textarea value={instructions} onChange={(e) => onField(setInstructions)(e.target.value)} placeholder="Descrivi il comportamento desiderato del modello (tono, utilizzo degli strumenti, stile di risposta)"
              className="mira-ring w-full flex-1 p-3 text-sm text-slate-200 bg-white/5 border border-white/10 rounded-lg resize-none placeholder-slate-600 min-h-[120px]" />
          </section>
        </aside>

        {/* ChatArea */}
        <section className="flex-1 flex flex-col relative" style={{ backgroundColor: "#050507" }}>
          {/* Header actions */}
          <div className="absolute top-4 right-6 flex items-center space-x-2 z-10">
            {messages.length > 0 && (
              <button onClick={() => { setMessages([]); setLastMetrics(null); }} className="flex items-center px-3 py-1.5 text-sm font-medium text-slate-300 bg-slate-900 border border-slate-700 rounded-md hover:bg-slate-800 transition-colors">
                <ICheck className="mr-1.5 text-slate-500" /> Nuova chat
              </button>
            )}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-6 pt-8 pb-4">
            <div className="max-w-4xl mx-auto space-y-6">
              {messages.length === 0 && !busy && (
                  <div className="flex flex-col items-center justify-center py-20 text-center">
                  <img src="/logo-mira.png" alt="MIRA" className="w-16 h-16 object-contain mira-logo mb-4" />
                  <h2 className="text-lg font-semibold brand-grad">MIRA Playground</h2>
                  <p className="text-sm text-slate-500 mt-2 max-w-md">Configura l'agente nella sidebar, poi scrivi un messaggio per testarlo. L'agente userà i tool (search_kb, query_orders, search_code, ecc.) autonomamente.</p>
                </div>
              )}
              {messages.map((m, i) => (
                <div key={i} className={m.role === "user" ? "bg-slate-900/60 rounded-xl p-5 border border-slate-800" : "px-5"}>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-semibold text-slate-200">{m.role === "user" ? "User" : "Assistant"}</h3>
                    <button onClick={() => delMsg(i)} className="text-slate-600 hover:text-rose-400 transition"><ITrash /></button>
                  </div>
                  <pre className="text-slate-200 text-base whitespace-pre-wrap font-sans">{m.content}</pre>
                  {m.images && m.images.length > 0 && (
                    <div className="mt-3 flex gap-2 flex-wrap">{m.images.map((im, j) => <img key={j} src={im} className="max-h-48 rounded-lg border border-slate-800" />)}</div>
                  )}
                  {m.trace && m.trace.length > 0 && (
                    <details className="mt-3">
                      <summary className="text-xs text-slate-500 cursor-pointer hover:text-slate-400">Trace ({m.trace.length} step)</summary>
                      <pre className="text-xs mt-2 bg-slate-900/60 rounded-lg p-3 border border-slate-800 overflow-auto max-h-60 text-slate-400">{JSON.stringify(m.trace, null, 2)}</pre>
                    </details>
                  )}
                </div>
              ))}
              {busy && (
                <div className="px-5">
                  <h3 className="text-sm font-semibold text-slate-200 mb-2">Assistant</h3>
                  <div className="flex items-center gap-2 text-slate-500 text-sm">
                    <span className="inline-flex gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" style={{ animationDelay: "0.2s" }} />
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" style={{ animationDelay: "0.4s" }} />
                    </span>
                    esecuzione agente…
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>
          </div>

          {/* Input */}
          <div className="p-6 pt-2 pb-8 mx-auto w-full max-w-4xl">
            {lastMetrics && (
              <div className="flex justify-center mb-3">
                <div className="inline-flex items-center space-x-3 text-xs text-slate-500 bg-slate-900 border border-slate-800 rounded-full px-3 py-1">
                  <span className="flex items-center text-emerald-400"><IClock /> {lastMetrics.time}s</span>
                  <span className="flex items-center text-sky-400"><ISend /> {lastMetrics.steps} step</span>
                </div>
              </div>
            )}
            <div className="relative glass border border-white/10 rounded-2xl shadow-sm focus-within:ring-1 focus-within:ring-emerald-500/30 focus-within:border-emerald-500">
              <textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
                placeholder="Scrivi un messaggio..." rows={1} style={{ minHeight: 56 }}
                className="w-full block p-4 pr-14 text-base text-slate-100 bg-transparent border-0 resize-none focus:ring-0 placeholder-slate-600 outline-none" />
              <div className="absolute bottom-2 right-2">
                <button onClick={send} disabled={busy || !input.trim()}
                  className="p-2.5 mira-grad rounded-xl transition-all hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#050507] focus:ring-emerald-500/40 disabled:opacity-40">
                  <ISend />
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Modal: Aggiungi funzione (custom tool) — design playground dark */}
      {showToolModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 sm:p-6 animate-fadein" onClick={() => setShowToolModal(false)}>
          <div className="w-full max-w-[900px] glass-strong rounded-xl shadow-2xl flex flex-col relative overflow-hidden" onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <header className="px-6 pt-6 pb-4 flex justify-between items-start">
              <div className="flex-1 pr-4">
                <h2 className="text-[22px] font-semibold text-white leading-snug mb-1">Aggiungi funzione</h2>
                <div className="flex flex-wrap items-center text-[15px] text-slate-400">
                  <span>Definisci funzioni che il modello può chiamare per eseguire attività specifiche in base al contesto della conversazione.</span>
                  <div className="ml-auto relative">
                    <button onClick={() => setShowExamples((v) => !v)}
                      className="inline-flex items-center cursor-pointer text-slate-200 font-medium hover:bg-slate-800 px-2 py-1 rounded-md transition-colors">
                      Esempi
                      <svg className="w-4 h-4 ml-1 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M19 9l-7 7-7-7" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} /></svg>
                    </button>
                    {showExamples && (
                      <div className="absolute right-0 top-9 z-20 w-64 bg-slate-800 border border-slate-700 rounded-lg shadow-xl py-1 animate-fadein">
                        {EXAMPLES.map((ex) => (
                          <button key={ex.name} onClick={() => { setToolName(ex.name); setToolDesc(ex.desc); setToolParams(ex.params); setShowExamples(false); }}
                            className="w-full text-left px-3 py-2 hover:bg-slate-700 transition-colors">
                            <div className="text-sm font-medium text-slate-100 font-mono">{ex.name}</div>
                            <div className="text-xs text-slate-400 truncate">{ex.desc}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <button aria-label="Chiudi" onClick={() => setShowToolModal(false)}
                className="text-slate-500 hover:text-slate-300 focus:outline-none p-1 rounded-md hover:bg-slate-800 transition-colors">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M6 18L18 6M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} /></svg>
              </button>
            </header>

            {/* Body */}
            <main className="px-6 pb-8 pt-2 overflow-y-auto max-h-[75vh] space-y-7">
              {/* Nome */}
              <div>
                <label className="block text-[15px] font-medium text-slate-200 mb-2">Nome</label>
                <input value={toolName} onChange={(e) => setToolName(e.target.value)} placeholder="es., get_weather" type="text"
                  className="mira-ring block w-full bg-white/5 border border-white/10 rounded-lg text-slate-100 text-[15px] py-2.5 px-3 transition" />
              </div>
              {/* Descrizione */}
              <div>
                <label className="block text-[15px] font-medium text-slate-200 mb-2">Descrizione</label>
                <input value={toolDesc} onChange={(e) => setToolDesc(e.target.value)} placeholder="es., Ottieni il meteo attuale per una località" type="text"
                  className="mira-ring block w-full bg-white/5 border border-white/10 rounded-lg text-slate-100 text-[15px] py-2.5 px-3 transition" />
                <p className="mt-1.5 text-[13px] text-slate-500">Opzionale</p>
              </div>
              {/* Rigoroso toggle */}
              <div className="flex items-start justify-between py-1">
                <div className="pr-4">
                  <label className="block text-[15px] font-medium text-slate-200">Rigoroso</label>
                  <p className="text-[15px] text-slate-400 mt-1">Assicura che la risposta del modello segua sempre questo schema.</p>
                </div>
                <button type="button" role="switch" aria-checked={toolStrict} onClick={() => setToolStrict(!toolStrict)}
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 focus:ring-offset-[#050507] mt-1 ${toolStrict ? "bg-emerald-500" : "bg-slate-600"}`}>
                  <span className={`${toolStrict ? "translate-x-5" : "translate-x-0"} pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out`} />
                </button>
              </div>
              {/* JSON Schema Editor */}
              <div className="pb-14">
                <label className="block text-[15px] font-medium text-slate-200 mb-2">Parametri (JSON Schema)</label>
                <div className="relative rounded-lg border border-white/10 shadow-sm overflow-hidden bg-white/5">
                  <textarea value={toolParams} onChange={(e) => setToolParams(e.target.value)} rows={15} spellCheck={false}
                    className="block w-full border-0 bg-transparent text-slate-300 font-mono text-[14px] leading-relaxed focus:ring-0 p-4 resize-y outline-none" />
                </div>
              </div>
            </main>

            {/* Floating action button */}
            <div className="absolute bottom-6 right-6 z-10">
              <button aria-label="Conferma" onClick={async () => {
                if (!sel) { alert("Salva prima l'agente (invia un messaggio) per aggiungere funzioni."); return; }
                if (!toolName.trim()) { alert("Inserisci un nome."); return; }
                let params = {};
                try { params = JSON.parse(toolParams); } catch { alert("Parametri non sono JSON valido."); return; }
                await api.post(`/agents/${sel.id}/tools`, { name: toolName, description: toolDesc, schema_strict: toolStrict, parameters: params, kind: "custom" });
                setToolName(""); setToolDesc(""); setToolStrict(false); setToolParams('{"type":"object","properties":{}}');
                setShowToolModal(false);
                await load();
                const updated = (await api.get<Agent[]>("/agents")).find((x) => x.id === sel.id);
                if (updated) { setSel(updated); fillForm(updated); }
              }}
                className={`mira-grad rounded-[10px] p-2.5 hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#050507] focus:ring-emerald-500/40 shadow-md transition-all`}>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} /></svg>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
