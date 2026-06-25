import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { Rag } from "../lib/types";

// Icone
const s = (p: React.SVGProps<SVGSVGElement>) => ({
  width: 18, height: 18, viewBox: "0 0 24 24", fill: "none",
  stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, ...p,
});
const IPlus = (p: React.SVGProps<SVGSVGElement>) => <svg {...s(p)}><path d="M12 5v14M5 12h14" /></svg>;
const IPlay = (p: React.SVGProps<SVGSVGElement>) => <svg {...s(p)}><circle cx="12" cy="12" r="9" /><path d="m10 9 5 3-5 3z" /></svg>;
const IRefresh = (p: React.SVGProps<SVGSVGElement>) => <svg {...s(p)}><path d="M4 4v5h.582m15.356 2A8.001 8.001 0 0 0 4.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 0 1-15.357-2m15.357 2H15" /></svg>;
const IFile = (p: React.SVGProps<SVGSVGElement>) => <svg {...s(p)}><path d="M14 3v5h5M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /></svg>;
const IDoc = (p: React.SVGProps<SVGSVGElement>) => <svg {...s({ width: 16, height: 16, ...p })}><path d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9z" /></svg>;
const ITrash = (p: React.SVGProps<SVGSVGElement>) => <svg {...s({ width: 16, height: 16, ...p })}><path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" /></svg>;
const ISearch = (p: React.SVGProps<SVGSVGElement>) => <svg {...s(p)}><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>;
const ICheck = (p: React.SVGProps<SVGSVGElement>) => <svg {...s({ width: 16, height: 16, ...p })}><path d="M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" /></svg>;
const IClose = (p: React.SVGProps<SVGSVGElement>) => <svg {...s({ width: 16, height: 16, ...p })}><path d="M6 18 18 6M6 6l12 12" /></svg>;
const IUpload = (p: React.SVGProps<SVGSVGElement>) => <svg {...s({ width: 24, height: 24, ...p })}><path d="M12 15V3m0 0L8 7m4-4 4 4M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4" /></svg>;

interface RagDoc {
  id: number; content: string; filename: string | null; file_type: string | null;
  file_size: number | null; stored_name: string | null; ext: string | null;
  source: string; created_at: string;
}

const EMBEDDING_MODELS = ["text-embedding-3-small", "text-embedding-3-large", "text-embedding-ada-002"];
const CHUNK_STRATEGIES = ["Ricorsivo (Carattere)", "Testo fisso", "Semantico"];
const BACKENDS = ["chroma", "faiss", "qdrant", "numpy"];

export default function RagPage() {
  const [rags, setRags] = useState<Rag[]>([]);
  const [backends, setBackends] = useState<string[]>([]);
  const [selRag, setSelRag] = useState<Rag | null>(null);
  const [docs, setDocs] = useState<RagDoc[]>([]);
  const [view, setView] = useState<"library" | "upload">("library");

  // Upload state
  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // RAG settings
  const [ragBackend, setRagBackend] = useState("chroma");
  const [embeddingModel, setEmbeddingModel] = useState("text-embedding-3-small");
  const [chunkStrategy, setChunkStrategy] = useState(0);
  const [chunkSize, setChunkSize] = useState(512);
  const [chunkOverlap, setChunkOverlap] = useState(50);
  const [topK, setTopK] = useState(5);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Search (library)
  const [query, setQuery] = useState("come funziona il rimborso?");
  const [results, setResults] = useState<string[]>([]);
  const [answer, setAnswer] = useState<string | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);

  // New RAG
  const [showNewRag, setShowNewRag] = useState(false);
  const [newRagName, setNewRagName] = useState("");
  const [newRagBackend, setNewRagBackend] = useState("chroma");

  const load = () => { api.get<Rag[]>("/rags").then(setRags); api.get<{ backends: string[] }>("/rags/backends").then((r) => setBackends(r.backends)); };
  useEffect(() => { load(); }, []);

  const loadDocs = (ragId: number) => {
    api.get<RagDoc[]>(`/rags/${ragId}/documents`).then(setDocs);
  };

  const selectRag = (r: Rag) => {
    setSelRag(r);
    setRagBackend(r.backend);
    if (r.embedding_model) setEmbeddingModel(r.embedding_model);
    loadDocs(r.id);
    setResults([]);
    setAnswer(null);
  };

  const createRag = async () => {
    if (!newRagName.trim()) return;
    const r = await api.post<Rag>("/rags", { name: newRagName, backend: newRagBackend, embedding_model: embeddingModel });
    setShowNewRag(false); setNewRagName("");
    await load();
    selectRag((await api.get<Rag[]>("/rags")).find((x) => x.id === r.id)!);
  };

  const onFile = (f: File) => {
    setFile(f);
    // Crea anteprima URL per immagini; per PDF usa l'oggetto URL; per txt legge il contenuto.
    if (f.type.startsWith("image/")) {
      setFilePreview(URL.createObjectURL(f));
    } else if (f.type === "application/pdf") {
      setFilePreview(URL.createObjectURL(f));
    } else {
      // txt: leggi i primi 5000 caratteri
      const reader = new FileReader();
      reader.onload = () => setFilePreview(String(reader.result).slice(0, 5000));
      reader.readAsText(f);
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault(); setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) onFile(f);
  };

  const reset = () => {
    setFile(null); setFilePreview(null); setMsg(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const estTokens = file ? Math.ceil(file.size / 4) : 0;
  const estChunks = Math.ceil(estTokens / chunkSize);

  const runRag = async () => {
    if (!file) { setMsg({ ok: false, text: "Seleziona un file." }); return; }
    let rag = selRag;
    if (!rag) {
      setMsg({ ok: false, text: "Seleziona o crea un RAG." }); return;
    }
    setBusy(true); setMsg(null);
    try {
      const res = await api.upload<{ id: number; filename: string; chars: number }>(`/rags/${rag.id}/upload`, file, { chunk_size: chunkSize, chunk_overlap: chunkOverlap });
      setMsg({ ok: true, text: `"${res.filename}" caricato e indicizzato (${res.chars} caratteri).` });
      await loadDocs(rag.id);
      setTimeout(() => { setView("library"); reset(); setMsg(null); }, 2000);
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    }
    setBusy(false);
  };

  const search = async () => {
    if (!selRag || !query.trim()) return;
    setSearchBusy(true);
    setAnswer(null);
    try {
      const r = await api.post<{ answer: string; documents: string[]; document_names?: string[] }>(`/rags/${selRag.id}/ask`, { query, k: topK });
      setResults(r.document_names && r.document_names.length > 0 ? r.document_names : r.documents);
      setAnswer(r.answer);
    } catch (e: any) { setResults([]); setAnswer(null); }
    setSearchBusy(false);
  };

  const delDoc = async (docId: number) => {
    if (!selRag) return;
    await api.del(`/rags/${selRag.id}/documents/${docId}`);
    loadDocs(selRag.id);
  };

  // ============ VISTA UPLOAD (split-screen) ============
  if (view === "upload") {
    return (
      <div className="h-full flex flex-col overflow-hidden">
        {/* Header */}
        <header className="flex items-center justify-between px-6 py-3 border-b border-white/5 glass-strong shrink-0">
          <div className="flex items-center gap-3">
            <button onClick={() => { setView("library"); reset(); }} className="text-slate-400 hover:text-slate-200 text-sm font-medium transition">← Torna alla library</button>
            <h1 className="text-xl font-semibold text-white tracking-tight">Intelligenza dei Documenti</h1>
          </div>
          <div className="flex items-center space-x-2">
            <button onClick={() => fileInputRef.current?.click()} className="flex items-center px-4 py-2 border border-slate-700 rounded-md text-sm font-medium text-slate-300 bg-slate-900 hover:bg-slate-800 transition">
              <IPlus className="mr-2 h-4 w-4 text-slate-500" /> Aggiungi file
            </button>
            <button onClick={reset} className="flex items-center px-4 py-2 border border-slate-700 rounded-md text-sm font-medium text-slate-300 bg-slate-900 hover:bg-slate-800 transition">
              <IRefresh className="mr-2 h-4 w-4 text-slate-500" /> Ricomincia
            </button>
            <button onClick={runRag} disabled={busy || !file || !selRag}
              className="flex items-center px-6 py-2 border border-transparent rounded-md text-sm font-medium mira-grad hover:brightness-110 disabled:opacity-40 transition">
              <IPlay className="mr-2 h-4 w-4" /> {busy ? "Indicizzazione…" : "Esegui RAG"}
            </button>
          </div>
        </header>

        <input ref={fileInputRef} type="file" accept=".pdf,.txt,.md,.csv,.json,.py,.js,.ts,.png,.jpg,.jpeg,.gif,.webp"
          className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); }} />

        {msg && (
          <div className={`px-6 py-2 text-sm ${msg.ok ? "text-emerald-400 bg-emerald-500/10 border-b border-emerald-500/20" : "text-rose-400 bg-rose-500/10 border-b border-rose-500/20"}`}>
            {msg.text}
          </div>
        )}

        <main className="flex-1 flex overflow-hidden" style={{ backgroundColor: "#050507" }}>
          {/* Left: Document Viewer */}
          <section className="w-1/2 flex flex-col border-r border-slate-800 bg-slate-900/20 relative">
            {/* Document toolbar */}
            <div className="flex items-center justify-between px-4 py-2 border-b border-slate-800 bg-slate-900/40 text-sm shrink-0">
              <div className="flex items-center space-x-2 truncate">
                <IFile className="h-4 w-4 text-indigo-400 shrink-0" />
                <span className="font-medium text-slate-200 truncate">{file?.name || "Nessun file"}</span>
              </div>
              <div className="flex items-center text-slate-500">
                {file && <><ICheck className="h-4 w-4 mr-1 text-emerald-400" /> {Math.round(file.size / 1024)} KB</>}
              </div>
            </div>

            {/* Document render area */}
            <div className="flex-1 overflow-auto p-8 flex justify-center items-center" style={{ backgroundColor: "#050507" }}>
              {!file ? (
                <div
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={onDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`w-full h-full border-2 border-dashed rounded-xl flex flex-col items-center justify-center cursor-pointer transition ${dragOver ? "border-indigo-500 bg-indigo-500/5" : "border-slate-700 hover:border-slate-600 hover:bg-slate-900/30"}`}>
                  <IUpload className="text-slate-600 mb-3" />
                  <p className="text-slate-400 text-sm font-medium">Trascina qui un file o clicca per selezionare</p>
                  <p className="text-slate-600 text-xs mt-1">PDF, TXT, MD, CSV, JSON, immagini</p>
                </div>
              ) : filePreview ? (
                file.type.startsWith("image/") ? (
                  <img src={filePreview} alt="anteprima" className="max-w-full max-h-full object-contain rounded-lg shadow-lg border border-slate-800" />
                ) : file.type === "application/pdf" ? (
                  <iframe src={filePreview} className="w-full h-full rounded-lg border border-slate-800" title="PDF preview" />
                ) : (
                  <pre className="w-full h-full text-sm text-slate-300 font-mono overflow-auto bg-slate-900/60 rounded-lg p-6 border border-slate-800">{filePreview}</pre>
                )
              ) : null}
            </div>
          </section>

          {/* Right: Configuration */}
          <section className="w-1/2 flex flex-col bg-slate-900/20 overflow-y-auto">
            <div className="p-6 space-y-6">
              <div className="pb-4 border-b border-slate-800">
                <h2 className="text-lg font-semibold text-slate-200">Impostazioni RAG</h2>
                <p className="text-sm text-slate-500 mt-1">Configura i parametri per l'estrazione e l'indicizzazione dei dati.</p>
              </div>

              {/* RAG Selection */}
              <div className="space-y-3">
                <label className="text-sm font-medium text-slate-300">RAG di destinazione</label>
                {selRag ? (
                  <div className="flex items-center justify-between p-3 bg-slate-900/60 rounded-lg border border-indigo-500/30">
                    <div>
                      <div className="text-sm font-medium text-slate-100">{selRag.name}</div>
                      <div className="text-xs text-slate-500">{selRag.backend} · {selRag.embedding_model || "default"}</div>
                    </div>
                    <button onClick={() => setSelRag(null)} className="text-slate-500 hover:text-slate-300"><IClose /></button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {rags.length > 0 && (
                      <select onChange={(e) => { const r = rags.find((x) => x.id === +e.target.value); if (r) selectRag(r); }} value=""
                        className="w-full px-3 py-2.5 text-sm bg-slate-900/60 border border-slate-700 rounded-md text-slate-200 outline-none focus:border-indigo-500">
                        <option value="">Seleziona RAG esistente…</option>
                        {rags.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.backend})</option>)}
                      </select>
                    )}
                    {!showNewRag ? (
                      <button onClick={() => setShowNewRag(true)} className="flex items-center gap-1.5 text-sm text-indigo-400 hover:text-indigo-300 transition">
                        <IPlus className="w-4 h-4" /> Crea nuovo RAG
                      </button>
                    ) : (
                      <div className="p-3 bg-slate-900/60 rounded-lg border border-slate-700 space-y-2">
                        <input value={newRagName} onChange={(e) => setNewRagName(e.target.value)} placeholder="Nome RAG"
                          className="w-full px-3 py-2 text-sm bg-white/5 border border-white/10 rounded-md text-slate-100 mira-ring" />
                        <div className="flex gap-2">
                          {BACKENDS.map((b) => (
                            <button key={b} onClick={() => setNewRagBackend(b)}
                              className={`flex-1 py-1.5 rounded text-xs font-medium transition ${newRagBackend === b ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/40" : "text-slate-500 border border-slate-700 hover:bg-slate-800"}`}>
                              {b}
                            </button>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <button onClick={createRag} className="px-3 py-1.5 text-sm font-medium mira-grad rounded-md hover:brightness-110 transition">Crea</button>
                          <button onClick={() => setShowNewRag(false)} className="px-3 py-1.5 text-sm text-slate-400 hover:text-slate-200">Annulla</button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <hr className="border-slate-800" />

              {/* Modello Embedding */}
              <div className="grid grid-cols-3 gap-4 items-center">
                <label className="text-sm font-medium text-slate-300 col-span-1">Modello Embedding</label>
                <div className="col-span-2">
                  <select value={embeddingModel} onChange={(e) => setEmbeddingModel(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm bg-slate-900/60 border border-slate-700 rounded-md text-slate-200 outline-none focus:border-indigo-500">
                    {EMBEDDING_MODELS.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
              </div>

              <hr className="border-slate-800" />

              {/* Chunking */}
              <div className="grid grid-cols-3 gap-4 items-center">
                <label className="text-sm font-medium text-slate-300 col-span-1">Strategia Chunking</label>
                <div className="col-span-2">
                  <select value={chunkStrategy} onChange={(e) => setChunkStrategy(+e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-900/60 border border-slate-700 rounded-md text-slate-200 outline-none focus:border-indigo-500">
                    {CHUNK_STRATEGIES.map((c, i) => <option key={i} value={i}>{c}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 items-center">
                <label className="text-sm font-medium text-slate-300 col-span-1">Dimensione Chunk</label>
                <div className="col-span-2 flex items-center space-x-4">
                  <input type="range" min="100" max="2000" value={chunkSize} onChange={(e) => setChunkSize(+e.target.value)} className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500" />
                  <input type="number" value={chunkSize} onChange={(e) => setChunkSize(+e.target.value)}
                    className="w-24 px-2 py-1.5 text-sm bg-slate-900/60 border border-slate-700 rounded-md text-slate-200 outline-none focus:border-indigo-500" />
                  <span className="text-sm text-slate-500">token</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 items-center">
                <label className="text-sm font-medium text-slate-300 col-span-1">Sovrapposizione</label>
                <div className="col-span-2 flex items-center space-x-4">
                  <input type="range" min="0" max="500" value={chunkOverlap} onChange={(e) => setChunkOverlap(+e.target.value)} className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500" />
                  <input type="number" value={chunkOverlap} onChange={(e) => setChunkOverlap(+e.target.value)}
                    className="w-24 px-2 py-1.5 text-sm bg-slate-900/60 border border-slate-700 rounded-md text-slate-200 outline-none focus:border-indigo-500" />
                  <span className="text-sm text-slate-500">token</span>
                </div>
              </div>

              <hr className="border-slate-800" />

              {/* Top-K */}
              <div className="grid grid-cols-3 gap-4 items-center">
                <label className="text-sm font-medium text-slate-300 col-span-1">Top-K Risultati</label>
                <div className="col-span-2">
                  <input type="number" min="1" max="20" value={topK} onChange={(e) => setTopK(+e.target.value)}
                    className="w-24 px-2 py-1.5 text-sm bg-slate-900/60 border border-slate-700 rounded-md text-slate-200 outline-none focus:border-indigo-500" />
                </div>
              </div>

              <hr className="border-slate-800" />

              {/* Stato RAG */}
              <div className="mt-4 bg-indigo-500/10 border border-indigo-500/20 rounded-lg p-4">
                <h3 className="text-sm font-semibold text-indigo-300 mb-2">Stato RAG</h3>
                <ul className="space-y-1 text-sm text-indigo-300/80">
                  <li className="flex justify-between"><span>Stato Documento:</span> <span className="font-medium text-emerald-400">{file ? "Pronto per indicizzazione" : "Nessun file"}</span></li>
                  <li className="flex justify-between"><span>Stima Token:</span> <span className="font-medium">~{estTokens.toLocaleString()}</span></li>
                  <li className="flex justify-between"><span>Chunk Stimati:</span> <span className="font-medium">~{estChunks}</span></li>
                  <li className="flex justify-between"><span>RAG destinazione:</span> <span className="font-medium">{selRag ? selRag.name : "—"}</span></li>
                </ul>
              </div>
            </div>
          </section>
        </main>
      </div>
    );
  }

  // ============ VISTA LIBRARY ============
  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-3 border-b border-white/5 glass-strong shrink-0">
        <div>
          <h1 className="text-xl font-semibold text-white tracking-tight">RAG — Knowledge Base</h1>
          <p className="text-sm text-slate-500 mt-0.5">{selRag ? `${selRag.name} · ${selRag.backend} · ${docs.length} documenti` : "Seleziona un RAG o creane uno nuovo"}</p>
        </div>
        <div className="flex items-center gap-2">
          {selRag && (
            <button onClick={() => setView("upload")}
              className="flex items-center px-4 py-2 border border-transparent rounded-md text-sm font-medium mira-grad hover:brightness-110 transition">
              <IPlus className="mr-2 h-4 w-4" /> Aggiungi file
            </button>
          )}
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar: RAG list */}
        <aside className="w-64 border-r border-slate-800 bg-slate-900/40 flex flex-col shrink-0">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">RAG</span>
            <button onClick={() => setShowNewRag(true)} className="hover:bg-slate-800 p-1 rounded transition"><IPlus className="w-4 h-4 text-slate-500" /></button>
          </div>
          <div className="flex-1 overflow-y-auto py-2">
            {rags.length === 0 && <div className="px-4 py-4 text-sm text-slate-600">Nessun RAG.</div>}
            {rags.map((r) => (
              <button key={r.id} onClick={() => selectRag(r)}
                className={`w-full text-left px-4 py-2.5 border-l-2 transition ${selRag?.id === r.id ? "border-emerald-500 bg-emerald-500/10" : "border-transparent hover:bg-slate-800/50"}`}>
                <div className="text-sm font-medium text-slate-100 truncate">{r.name}</div>
                <div className="text-xs text-slate-500 mt-0.5">{r.backend}</div>
              </button>
            ))}
          </div>

          {showNewRag && (
            <div className="p-3 border-t border-slate-800 space-y-2">
              <input value={newRagName} onChange={(e) => setNewRagName(e.target.value)} placeholder="Nome RAG"
                className="w-full px-3 py-2 text-sm mira-ring bg-white/5 border border-white/10 rounded-md text-slate-100" />
              <div className="flex gap-1">
                {BACKENDS.map((b) => (
                  <button key={b} onClick={() => setNewRagBackend(b)}
                    className={`flex-1 py-1 rounded text-[10px] font-medium transition ${newRagBackend === b ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/40" : "text-slate-500 border border-slate-700"}`}>
                    {b}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <button onClick={createRag} className="px-3 py-1.5 text-xs font-medium mira-grad rounded hover:brightness-110 transition">Crea</button>
                <button onClick={() => setShowNewRag(false)} className="px-3 py-1.5 text-xs text-slate-400">Annulla</button>
              </div>
            </div>
          )}
        </aside>

        {/* Main: documents + search */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {!selRag ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-600 text-sm">
              <IFile className="mb-3 text-4xl opacity-30" />
              Seleziona un RAG dalla sidebar o creane uno nuovo.
            </div>
          ) : (
            <>
              {/* Documents */}
              <div className="flex-1 overflow-y-auto px-6 py-4">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-sm font-semibold text-slate-200 uppercase tracking-wider">Documenti caricati ({docs.length})</h2>
                </div>

                {docs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-slate-600 text-sm">
                    <IFile className="mb-3 text-3xl opacity-30" />
                    Nessun documento. Clicca «Aggiungi file» per caricare.
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-3">
                    {docs.map((d) => (
                      <div key={d.id} className="group relative bg-slate-900/40 rounded-lg border border-slate-800 p-4 hover:border-slate-700 transition">
                        <div className="flex items-start gap-3">
                          <div className="w-10 h-10 flex items-center justify-center bg-slate-800 border border-slate-700 rounded-lg shrink-0">
                            {d.ext === ".pdf" ? <span className="text-rose-400 text-xs font-bold">PDF</span> :
                             d.ext && d.ext.match(/\.(png|jpg|jpeg|gif|webp)$/) ? <span className="text-indigo-400 text-xs font-bold">IMG</span> :
                             <IDoc className="text-slate-400" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h3 className="text-sm font-medium text-slate-100 truncate">{d.filename || "Documento"}</h3>
                            <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{d.content.slice(0, 120)}</p>
                            <div className="flex items-center gap-2 mt-2 text-xs text-slate-600">
                              {d.file_size && <span>{Math.round(d.file_size / 1024)} KB</span>}
                              {d.ext && <span className="uppercase">{d.ext}</span>}
                            </div>
                          </div>
                        </div>
                        <button onClick={() => delDoc(d.id)}
                          className="absolute top-2 right-2 text-slate-600 opacity-0 group-hover:opacity-100 hover:text-rose-400 p-1 transition">
                          <ITrash />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Search bar */}
              <div className="border-t border-slate-800 p-4 bg-slate-900/40 shrink-0">
                <div className="flex gap-2">
                  <div className="flex-1 relative">
                    <ISearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-600" />
                    <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && search()} placeholder="Poni una domanda specifica al RAG..."
                      className="mira-ring w-full pl-10 pr-3 py-2.5 text-sm bg-white/5 border border-white/10 rounded-lg text-slate-100 placeholder-slate-600 transition" />
                  </div>
                  <button onClick={search} disabled={searchBusy || !query.trim()}
                    className="px-4 py-2.5 text-sm font-medium mira-grad rounded-lg hover:brightness-110 disabled:opacity-40 transition">
                    {searchBusy ? "…" : "Chiedi"}
                  </button>
                </div>
                {answer && (
                  <div className="mt-4 p-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-100 text-sm leading-relaxed">
                    <h3 className="font-semibold mb-2 text-emerald-400">Risposta:</h3>
                    {answer}
                  </div>
                )}
                {results.length > 0 && (
                  <div className="mt-4 space-y-2">
                    <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Documenti recuperati ({results.length})</div>
                    {results.map((r, i) => (
                      <div key={i} className="text-sm glass rounded-lg p-3 text-slate-300">
                        <span className="text-slate-600 mr-2">#{i + 1}</span>{r}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
