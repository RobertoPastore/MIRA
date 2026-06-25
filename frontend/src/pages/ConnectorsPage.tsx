import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { Connector } from "../lib/types";

// Icone
const s = (p: React.SVGProps<SVGSVGElement>) => ({
  width: 18, height: 18, viewBox: "0 0 24 24", fill: "none",
  stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, ...p,
});
const IPlus = (p: React.SVGProps<SVGSVGElement>) => <svg {...s(p)}><path d="M12 5v14M5 12h14" /></svg>;
const ICode = (p: React.SVGProps<SVGSVGElement>) => <svg {...s({ width: 16, height: 16, ...p })}><path d="m8 6-6 6 6 6M16 6l6 6-6 6" /></svg>;
const ISearch = (p: React.SVGProps<SVGSVGElement>) => <svg {...s({ width: 16, height: 16, ...p })}><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>;
const IChevron = (p: React.SVGProps<SVGSVGElement>) => <svg {...s({ width: 14, height: 14, ...p })}><path d="m8 9 4-4 4 4m0 6-4 4-4-4" /></svg>;
const IClose = (p: React.SVGProps<SVGSVGElement>) => <svg {...s({ width: 16, height: 16, ...p })}><path d="M6 18 18 6M6 6l12 12" /></svg>;
const ITrash = (p: React.SVGProps<SVGSVGElement>) => <svg {...s({ width: 16, height: 16, ...p })}><path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" /></svg>;
const IPlug = (p: React.SVGProps<SVGSVGElement>) => <svg {...s({ width: 20, height: 20, ...p })}><path d="M9 2v6m6-6v6M6 8h12v3a6 6 0 0 1-12 0zM12 17v5" /></svg>;

export default function ConnectorsPage() {
  const [items, setItems] = useState<Connector[]>([]);
  const [tools, setTools] = useState<Record<number, any[]>>({});
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [selId, setSelId] = useState<number | null>(null);
  // form
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [transport, setTransport] = useState("sse");

  const load = () => api.get<Connector[]>("/connectors").then(setItems);
  useEffect(() => { load(); }, []);

  const filtered = items.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    c.url.toLowerCase().includes(search.toLowerCase())
  );

  const create = async () => {
    if (!name.trim() || !url.trim()) return;
    await api.post("/connectors", { name, url, transport });
    setName(""); setUrl(""); setTransport("sse"); setShowModal(false); load();
  };
  const del = async (id: number) => { await api.del(`/connectors/${id}`); load(); };

  const showTools = async (c: Connector) => {
    setSelId(selId === c.id ? null : c.id);
    if (selId !== c.id) {
      try { const r = await api.get<any[]>(`/connectors/${c.id}/tools`); setTools({ ...tools, [c.id]: r }); }
      catch (e: any) { setTools({ ...tools, [c.id]: [{ name: "errore", description: e.message, inputSchema: {} }] }); }
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header */}
      <header className="px-8 pt-8 pb-6 border-b border-slate-800 flex justify-between items-start shrink-0">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <h1 className="text-2xl font-semibold text-white">Connettori</h1>
            <span className="bg-indigo-500/10 text-indigo-300 text-xs font-medium px-2.5 py-1 rounded-md border border-indigo-500/20">MCP</span>
          </div>
          <p className="text-slate-500 text-sm">Crea e gestisci i tuoi connettori MCP online</p>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={() => setShowModal(true)}
            className="flex items-center gap-2 mira-grad hover:brightness-110 text-sm font-medium py-2 px-4 rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/40">
            <IPlus className="w-4 h-4" /> Aggiungi Connettore
          </button>
        </div>
      </header>

      {/* Toolbar (search) */}
      <div className="px-8 py-3.5 border-b border-white/5 glass flex justify-end shrink-0">
        <div className="relative w-64">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <ISearch className="text-slate-500" />
          </div>
          <input value={search} onChange={(e) => setSearch(e.target.value)} type="text" placeholder="Cerca"
            className="block w-full pl-10 pr-3 py-2 border border-slate-700 rounded-md bg-slate-900/60 text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 text-sm transition-colors" />
        </div>
      </div>

      {/* Table header */}
      <div className="grid grid-cols-12 gap-4 px-8 py-3 glass border-b border-white/5 text-xs font-medium text-slate-500 uppercase tracking-wider items-center shrink-0">
        <div className="col-span-6 flex items-center gap-1">Nome</div>
        <div className="col-span-2 flex items-center gap-1">Tipo</div>
        <div className="col-span-2 flex items-center gap-1">Credenziali</div>
        <div className="col-span-2 flex items-center justify-end gap-1">Aggiornato</div>
      </div>

      {/* Group header */}
      <div className="px-8 py-3 glass border-b border-white/5 flex items-center gap-2 shrink-0">
        <IChevron className="text-slate-500" />
        <div className="w-2 h-2 rounded-full bg-indigo-500" />
        <span className="text-sm font-medium text-slate-200">Disponibili</span>
        <span className="bg-slate-800 text-slate-400 text-xs font-medium px-2 py-0.5 rounded-full border border-slate-700">{filtered.length}</span>
      </div>

      {/* Connector list */}
      <div className="flex-1 overflow-auto ">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-600 text-sm">
            <IPlug className="mb-3 text-3xl opacity-40" />
            {items.length === 0 ? "Nessun connettore. Clicca «Aggiungi Connettore» per iniziare." : "Nessun risultato per la ricerca."}
          </div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {filtered.map((c) => (
              <div key={c.id}>
                <div onClick={() => showTools(c)}
                  className="grid grid-cols-12 gap-4 px-8 py-4 items-center hover:bg-slate-900/40 transition-colors cursor-pointer group">
                  <div className="col-span-6 flex items-center gap-4">
                    <div className="w-10 h-10 flex items-center justify-center bg-slate-900 border border-slate-700 rounded-lg shrink-0">
                      <IPlug className="text-slate-400" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-medium text-slate-100">{c.name}</h3>
                      <p className="text-sm text-slate-500 truncate mt-0.5">{c.url}</p>
                    </div>
                  </div>
                  <div className="col-span-2">
                    <span className="bg-slate-800 text-slate-400 text-xs font-medium px-2 py-1 rounded border border-slate-700 uppercase">{c.transport}</span>
                  </div>
                  <div className="col-span-2 text-sm text-slate-500">
                    {tools[c.id] ? <span className="text-emerald-400 text-xs">{tools[c.id].length} tool</span> : <span className="text-slate-600">—</span>}
                  </div>
                  <div className="col-span-2 flex items-center justify-end gap-2">
                    <span className="text-sm text-slate-500">recente</span>
                    <button onClick={(e) => { e.stopPropagation(); del(c.id); }}
                      className="text-slate-600 opacity-0 group-hover:opacity-100 hover:text-rose-400 p-1 transition"><ITrash /></button>
                  </div>
                </div>
                {/* Expanded tools */}
                {selId === c.id && tools[c.id] && (
                  <div className="px-8 pb-4 bg-slate-900/30 animate-fadein">
                    <div className="ml-14 rounded-lg glass p-4">
                      <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Tool esposti ({tools[c.id].length})</div>
                      {tools[c.id].length === 0 ? (
                        <div className="text-sm text-slate-600">Nessun tool disponibile.</div>
                      ) : (
                        <div className="space-y-2">
                          {tools[c.id].map((t, i) => (
                            <div key={i} className="p-2.5 bg-slate-900/60 rounded-lg border border-slate-800">
                              <div className="text-sm font-medium text-slate-200 font-mono">{t.name}</div>
                              <div className="text-xs text-slate-500 mt-0.5">{t.description}</div>
                              {t.inputSchema && (
                                <pre className="text-xs mt-2 text-slate-500 font-mono overflow-auto max-h-32">{JSON.stringify(t.inputSchema, null, 2)}</pre>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal: Aggiungi connettore */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-fadein" onClick={() => setShowModal(false)}>
          <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-xl shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b border-slate-800">
              <h2 className="text-lg font-semibold text-white">Aggiungi Connettore</h2>
              <button onClick={() => setShowModal(false)} className="text-slate-500 hover:text-slate-300 p-1 rounded hover:bg-slate-800 transition"><IClose /></button>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Nome</label>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="es. Math server"
                  className="w-full px-3 py-2.5 text-sm mira-ring bg-white/5 border border-white/10 rounded-lg text-slate-100 transition" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">URL (online)</label>
                <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/sse"
                  className="w-full px-3 py-2.5 text-sm mira-ring bg-white/5 border border-white/10 rounded-lg text-slate-100 transition" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Transport</label>
                <div className="flex gap-2">
                  {["sse", "http"].map((t) => (
                    <button key={t} onClick={() => setTransport(t)}
                      className={`flex-1 py-2.5 rounded-lg text-sm font-medium transition ${transport === t ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/40" : "text-slate-500 border border-dashed border-slate-700 hover:bg-slate-800/50"}`}>
                      {t.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 px-6 pb-5">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm font-medium text-slate-400 hover:text-slate-200 transition">Annulla</button>
              <button onClick={create} disabled={!name.trim() || !url.trim()}
                className="px-4 py-2 text-sm font-medium mira-grad rounded-lg hover:brightness-110 disabled:opacity-40 transition">Aggiungi</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
