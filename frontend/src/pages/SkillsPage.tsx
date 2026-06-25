import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { Skill, Providers, Agent } from "../lib/types";
import { useAuth } from "../lib/auth";
import { Link } from "react-router-dom";

// Icone
const s = (p: React.SVGProps<SVGSVGElement>) => ({
  width: 18, height: 18, viewBox: "0 0 24 24", fill: "none",
  stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, ...p,
});
const IPlus = (p: React.SVGProps<SVGSVGElement>) => <svg {...s(p)}><path d="M12 5v14M5 12h14" /></svg>;
const IFolder = (p: React.SVGProps<SVGSVGElement>) => <svg {...s({ width: 16, height: 16, ...p })}><path d="M12 10.5v6m3-3H9m4.06-7.19-2.12-2.12a1.5 1.5 0 0 0-1.06-.44H4.5A2.25 2.25 0 0 0 2.25 6v12a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9a2.25 2.25 0 0 0-2.25-2.25h-5.38a1.5 1.5 0 0 1-1.06-.44z" /></svg>;
const IDoc = (p: React.SVGProps<SVGSVGElement>) => <svg {...s({ width: 16, height: 16, ...p })}><path d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9z" /></svg>;
const IDots = (p: React.SVGProps<SVGSVGElement>) => <svg {...s({ width: 16, height: 16, ...p })}><circle cx="6.75" cy="12" r=".75" /><circle cx="12.75" cy="12" r=".75" /><circle cx="18.75" cy="12" r=".75" /></svg>;
const ICheck = (p: React.SVGProps<SVGSVGElement>) => <svg {...s(p)}><path d="M5 13l4 4L19 7" /></svg>;
const ITrash = (p: React.SVGProps<SVGSVGElement>) => <svg {...s({ width: 16, height: 16, ...p })}><path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" /></svg>;
const IList = (p: React.SVGProps<SVGSVGElement>) => <svg {...s({ width: 16, height: 16, ...p })}><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg>;
const IKey = (p: React.SVGProps<SVGSVGElement>) => <svg {...s({ width: 14, height: 14, ...p })}><circle cx="8" cy="15" r="4" /><path d="m11 12 9-9M16 7l2 2" /></svg>;

export default function SkillsPage() {
  const { keysStatus } = useAuth();
  const [items, setItems] = useState<Skill[]>([]);
  const [prov, setProv] = useState<Providers | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selAgentId, setSelAgentId] = useState<number | "">("");
  const [showList, setShowList] = useState(false);

  // Editor state
  const [skillName, setSkillName] = useState("new-skill");
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);

  const load = () => {
    api.get<Skill[]>("/skills").then(setItems);
    api.get<Providers>("/agents/providers").then(setProv);
    api.get<Agent[]>("/agents").then(setAgents);
  };
  useEffect(() => { load(); }, []);

  const selAgent = agents.find((a) => a.id === selAgentId) || null;
  const ready = (p: string) => keysStatus ? (keysStatus as any)[p]?.configured : true;
  const canCreate = content.trim().length > 0 && !busy && selAgent !== null && ready(selAgent.model_provider);

  const create = async () => {
    if (!canCreate || !selAgent) return;
    setBusy(true); setMsg(null);
    try {
      // 1) Genera la skill con il provider/modello dell'agente selezionato.
      const sk = await api.post<Skill>("/skills/generate", {
        description: content, provider: selAgent.model_provider,
      });
      // 2) Aggiunge la skill come tool custom dell'agente creatore.
      await api.post(`/agents/${selAgent.id}/tools`, {
        name: sk.name, description: sk.description,
        schema_strict: false, parameters: sk.parameters, kind: "custom",
      });
      setContent(""); setSkillName("new-skill");
      setMsg({ ok: true, text: `Skill "${sk.name}" creata e assegnata a "${selAgent.name}".` });
      load();
      setTimeout(() => setMsg(null), 4000);
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    }
    setBusy(false);
  };

  const del = async (id: number) => { await api.del(`/skills/${id}`); load(); };

  // Toolbar: inserisce markdown nel textarea
  const insert = (before: string, after: string = "", placeholder: string = "") => {
    const el = editorRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = content.slice(start, end) || placeholder;
    const newText = content.slice(0, start) + before + selected + after + content.slice(end);
    setContent(newText);
    requestAnimationFrame(() => {
      el.focus();
      el.selectionStart = start + before.length;
      el.selectionEnd = start + before.length + selected.length;
    });
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Top Navigation */}
      <header className="h-[60px] border-b border-slate-800 bg-slate-900/60 flex items-center justify-between px-6 shrink-0 backdrop-blur-sm">
        <div className="flex items-center text-[15px]">
          <button onClick={() => setShowList((v) => !v)} className="text-slate-500 font-medium hover:text-slate-300 transition">Skills</button>
          <span className="mx-2 text-slate-600">/</span>
          <span className="font-semibold text-white">Nuova skill</span>
          {msg && <span className={`ml-4 text-sm ${msg.ok ? "text-emerald-400" : "text-rose-400"}`}>{msg.text}</span>}
        </div>
        <div className="flex items-center gap-3">
          {/* Agent selector — agente creatore a cui assegnare la skill */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Agente:</span>
            <select value={selAgentId} onChange={(e) => setSelAgentId(e.target.value ? +e.target.value : "")}
              className="bg-slate-900 border border-slate-700 rounded-md px-2.5 py-1.5 text-sm text-slate-200 outline-none focus:border-indigo-500 min-w-[180px]">
              <option value="">Seleziona agente…</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>{a.name} ({a.model_provider}/{a.model_name})</option>
              ))}
            </select>
            {selAgent ? (
              ready(selAgent.model_provider) ? <span className="text-xs text-emerald-400">pronto</span>
              : <Link to="/settings" className="text-xs text-amber-400 hover:underline flex items-center gap-1"><IKey /> configura</Link>
            ) : <span className="text-xs text-slate-600">nessun agente</span>}
          </div>
          <div className="h-6 w-px bg-slate-700" />
          {/* Crea button */}
          <button onClick={create} disabled={!canCreate}
            className={`flex items-center gap-1.5 font-medium py-1.5 px-4 rounded text-sm border transition ${canCreate ? "mira-grad border-transparent hover:brightness-110 cursor-pointer" : "bg-slate-800 text-slate-500 border-slate-700 cursor-not-allowed"}`}>
            {busy ? "Creazione…" : "Crea"}
          </button>
        </div>
      </header>

      {/* Skills list dropdown */}
      {showList && (
        <div className="absolute left-6 top-14 z-30 w-80 bg-slate-900 border border-slate-700 rounded-lg shadow-xl py-1 animate-fadein max-h-[70vh] overflow-y-auto">
          <div className="px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-800">Skill esistenti ({items.length})</div>
          {items.length === 0 && <div className="px-3 py-4 text-sm text-slate-500">Nessuna skill.</div>}
          {items.map((sk) => (
            <div key={sk.id} className="flex items-start group">
              <div className="flex-1 px-3 py-2.5">
                <div className="text-sm font-medium text-slate-100 font-mono">{sk.name}</div>
                <div className="text-xs text-slate-500 mt-0.5 line-clamp-2">{sk.description}</div>
              </div>
              <button onClick={() => del(sk.id)} className="px-2 py-2.5 text-slate-600 opacity-0 group-hover:opacity-100 hover:text-rose-400 transition"><ITrash /></button>
            </div>
          ))}
        </div>
      )}

      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header section: titolo + descrizione */}
        <section className="px-6 py-7 border-b border-white/5 glass-strong shrink-0">
          <input value={skillName} onChange={(e) => setSkillName(e.target.value)}
            className="text-3xl font-semibold bg-transparent outline-none text-white w-full mb-2 placeholder-slate-600"
            placeholder="new-skill" />
          <p className="text-slate-500 text-[15px]">
            {content.trim() ? content.trim().slice(0, 100) + (content.length > 100 ? "…" : "") : "Utilizza questa competenza quando l'utente chiede di…"}
          </p>
        </section>

        {/* Editor workspace */}
        <div className="flex flex-1 overflow-hidden">
          {/* Left sidebar: file explorer */}
          <aside className="w-[280px] border-r border-slate-800 bg-slate-900/40 flex flex-col shrink-0">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">File</span>
              <div className="flex items-center space-x-1 text-slate-500">
                <button className="hover:bg-slate-800 p-1 rounded transition"><IPlus width={16} height={16} /></button>
                <button className="hover:bg-slate-800 p-1 rounded transition"><IFolder /></button>
              </div>
            </div>
            <ul className="py-2">
              <li className="flex items-center justify-between px-4 py-2 hover:bg-slate-800/50 cursor-pointer group bg-slate-800/30">
                <div className="flex items-center space-x-2">
                  <IDoc className="text-slate-400" />
                  <span className="text-sm font-medium text-slate-200">SKILL.md</span>
                </div>
                <button className="text-slate-500 opacity-0 group-hover:opacity-100 p-1 hover:bg-slate-700 rounded transition-opacity"><IDots /></button>
              </li>
            </ul>
            {/* Skills count footer */}
            <div className="mt-auto px-4 py-3 border-t border-slate-800">
              <div className="text-xs text-slate-500">{items.length} skill salvate</div>
            </div>
          </aside>

          {/* Main editor area */}
          <section className="flex-1 flex flex-col relative" style={{ backgroundColor: "#050507" }}>
            {/* Editor header */}
            <div className="px-6 py-3 border-b border-slate-800 bg-slate-900/40">
              <span className="text-sm font-medium text-slate-200">SKILL.md</span>
            </div>
            {/* Editor content */}
            <div className="p-6 flex-1 relative flex flex-col">
              <textarea
                ref={editorRef}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Scrivi qui le istruzioni della skill in linguaggio naturale.

Es: Quando l'utente chiede di verificare lo stato di un ordine, usa l'ID ordine per cercare nel database e restituisci:
- Stato attuale (pending/shipped/delivered)
- Data di spedizione
- Numero di tracking
- Eventuali note"
                spellCheck={false}
                className="flex-1 w-full bg-transparent text-slate-200 text-[15px] leading-relaxed font-mono outline-none resize-none placeholder-slate-600"
              />

              {/* Floating toolbar */}
              {content.length > 0 && (
                <div className="absolute top-20 left-1/2 -translate-x-1/2 bg-slate-900 border border-slate-700 shadow-lg rounded-lg flex items-center px-2 py-1.5 space-x-1 z-10">
                  <button onClick={() => insert("# ", "", "Titolo")} className="flex items-center px-3 py-1.5 hover:bg-slate-800 rounded text-sm font-medium text-slate-300 transition">H1</button>
                  <button onClick={() => insert("## ", "", "Sottotitolo")} className="flex items-center px-3 py-1.5 hover:bg-slate-800 rounded text-sm font-medium text-slate-300 transition">H2</button>
                  <div className="h-5 w-px bg-slate-700 mx-1" />
                  <button onClick={() => insert("**", "**", "grassetto")} className="p-1.5 hover:bg-slate-800 rounded text-slate-400 transition" title="Bold">
                    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M14 12a4 4 0 0 0 0-8H6v8" /><path d="M15 20a4 4 0 0 0 0-8H6v8Z" /></svg>
                  </button>
                  <button onClick={() => insert("*", "*", "corsivo")} className="p-1.5 hover:bg-slate-800 rounded text-slate-400 transition" title="Italic">
                    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><line x1="19" x2="10" y1="4" y2="4" /><line x1="14" x2="5" y1="20" y2="20" /><line x1="15" x2="9" y1="4" y2="20" /></svg>
                  </button>
                  <button onClick={() => insert("- [ ] ", "", "task")} className="p-1.5 hover:bg-slate-800 rounded text-slate-400 transition" title="Checklist">
                    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="m9 11 3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></svg>
                  </button>
                  <div className="h-5 w-px bg-slate-700 mx-1" />
                  <button onClick={() => insert("`", "`", "code")} className="p-1.5 hover:bg-slate-800 rounded text-slate-400 transition" title="Code">
                    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" /></svg>
                  </button>
                  <button onClick={() => setContent("")} className="p-1.5 hover:bg-slate-800 rounded text-slate-400 transition" title="Cancella">
                    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" /><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" /></svg>
                  </button>
                </div>
              )}

              {/* Hint */}
              {content.length === 0 && (
                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 text-xs text-slate-600 text-center max-w-md">
                  Scrivi le istruzioni in linguaggio naturale, seleziona l'<span className="text-indigo-400 font-medium">agente creatore</span> in alto e clicca <span className="text-indigo-400 font-medium">Crea</span>.
                  L'LLM dell'agente genererà nome, descrizione e parametri, e la skill diventerà un tool di quell'agente.
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
