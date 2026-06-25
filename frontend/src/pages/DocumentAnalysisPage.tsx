import { useEffect, useRef, useState, useCallback } from "react";
import { api } from "../lib/api";
import { Agent, AnalyzeResult, DocBox, DocUploadOut } from "../lib/types";

// Icone SVG inline (stroke 1.8) stile playground dark.
const ic = (p: React.SVGProps<SVGSVGElement>) => ({
  width: 18, height: 18, viewBox: "0 0 24 24", fill: "none",
  stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, ...p,
});
const IPlus = (p: React.SVGProps<SVGSVGElement>) => <svg {...ic(p)}><path d="M12 5v14M5 12h14" /></svg>;
const IRefresh = (p: React.SVGProps<SVGSVGElement>) => <svg {...ic(p)}><path d="M4 4v5h.582m15.356 2A8.001 8.001 0 0 0 4.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 0 1-15.357-2m15.357 2H15" /></svg>;
const IPlay = (p: React.SVGProps<SVGSVGElement>) => <svg {...ic(p)}><path d="M14.752 11.168l-3.197-2.132A1 1 0 0 0 10 9.87v4.263a1 1 0 0 0 1.555.832l3.197-2.132a1 1 0 0 0 0-1.664zM21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" /></svg>;
const ICode = (p: React.SVGProps<SVGSVGElement>) => <svg {...ic(p)}><path d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" /></svg>;
const ICheck = (p: React.SVGProps<SVGSVGElement>) => <svg {...ic({ width: 16, height: 16, ...p })}><path d="M5 13l4 4L19 7" /></svg>;
const IChevron = (p: React.SVGProps<SVGSVGElement>) => <svg {...ic({ width: 16, height: 16, ...p })}><path d="m6 9 6 6 6-6" /></svg>;
const IHelp = (p: React.SVGProps<SVGSVGElement>) => <svg {...ic({ width: 14, height: 14, ...p })}><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2 0 1 1 3.5 2c-.6.3-1 .7-1 1.5v.5M12 17h.01" /></svg>;
const IClose = (p: React.SVGProps<SVGSVGElement>) => <svg {...ic({ width: 16, height: 16, ...p })}><path d="M6 18 18 6M6 6l12 12" /></svg>;
const IExternal = (p: React.SVGProps<SVGSVGElement>) => <svg {...ic({ width: 14, height: 14, ...p })}><path d="M10 6H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4M14 4h6m0 0v6m0-6L10 14" /></svg>;
const IFile = (p: React.SVGProps<SVGSVGElement>) => <svg {...ic(p)}><path d="M14 3v5h5M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /></svg>;
const IUpload = (p: React.SVGProps<SVGSVGElement>) => <svg {...ic({ width: 24, height: 24, ...p })}><path d="M12 15V3m0 0L8 7m4-4 4 4M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4" /></svg>;

// ---- Config costanti ----
const RESPONSE_FORMATS: { id: string; label: string; desc: string }[] = [
  { id: "builder_visuale", label: "Builder Visuale", desc: "Rappresentazione visuale a blocchi" },
  { id: "codice", label: "Codice", desc: "Estrai blocchi di codice" },
  { id: "dati_strutturati", label: "Dati strutturati", desc: "Output JSON strutturato" },
  { id: "risposta_elenco", label: "Risposta elenco", desc: "Elenco puntato sintetico" },
  { id: "classificazione", label: "Classificazione", desc: "Tipo, categoria, tag, confidenza" },
  { id: "risposta_semplice", label: "Risposta semplice", desc: "Sintesi testuale" },
  { id: "estrazione_identita", label: "Estrazione di identità", desc: "Persone, organizzazioni, date, IBAN, CF..." },
];

const BOX_TYPES: { type: string; label: string; color: string; ring: string }[] = [
  { type: "text", label: "Testo", color: "#38bdf8", ring: "ring-sky-400/40" },
  { type: "image", label: "Immagini", color: "#34d399", ring: "ring-emerald-400/40" },
  { type: "date", label: "Date", color: "#e879f9", ring: "ring-fuchsia-400/40" },
  { type: "header", label: "Intestazioni", color: "#fbbf24", ring: "ring-amber-400/40" },
  { type: "footer", label: "Piè di pagina", color: "#f472b6", ring: "ring-pink-400/40" },
  { type: "table", label: "Tabelle", color: "#22d3ee", ring: "ring-cyan-400/40" },
  { type: "entity", label: "Entità", color: "#818cf8", ring: "ring-indigo-400/40" },
  { type: "code", label: "Codice", color: "#2dd4bf", ring: "ring-teal-400/40" },
];
const colorFor = (t: string) => BOX_TYPES.find((b) => b.type === t)?.color || "#94a3b8";

const MAX_DOCS = 10;
const MAX_SIZE_MB = 50;

export default function DocumentAnalysisPage() {
  const [view, setView] = useState<"intro" | "analyze">("intro");
  const [agents, setAgents] = useState<Agent[]>([]);

  // Documento caricato.
  const [doc, setDoc] = useState<DocUploadOut | null>(null);

  // Upload (intro).
  const [dragOver, setDragOver] = useState(false);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Analyze view state.
  const [selAgentId, setSelAgentId] = useState<number | null>(null);
  const [showAgentList, setShowAgentList] = useState(false);
  const [responseFormat, setResponseFormat] = useState("risposta_semplice");
  const [showFormatList, setShowFormatList] = useState(false);
  const [pages, setPages] = useState("");
  const [extractImages, setExtractImages] = useState(true);
  const [extractHeaders, setExtractHeaders] = useState(true);
  const [extractFooters, setExtractFooters] = useState(true);
  const [extractBoxes, setExtractBoxes] = useState(true);
  const [tables, setTables] = useState("markdown_inline");
  const [annotateImages, setAnnotateImages] = useState(false);
  const [confidenceScores, setConfidenceScores] = useState("nessuno");

  // PDF viewer.
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [pageImgUrl, setPageImgUrl] = useState<string | null>(null);
  const [pageBoxes, setPageBoxes] = useState<DocBox[]>([]);
  const [visibleTypes, setVisibleTypes] = useState<Set<string>>(new Set(BOX_TYPES.map((b) => b.type)));
  const [selBox, setSelBox] = useState<DocBox | null>(null);

  // Risultato analisi.
  const [result, setResult] = useState<AnalyzeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [allBoxes, setAllBoxes] = useState<DocBox[]>([]);

  // Modali.
  const [showCode, setShowCode] = useState(false);
  const [showDocs, setShowDocs] = useState(false);

  useEffect(() => { api.get<Agent[]>("/agents").then(setAgents).catch(() => {}); }, []);
  useEffect(() => { if (agents.length && selAgentId == null) setSelAgentId(agents[0].id); }, [agents, selAgentId]);

  // ---- Upload (intro) ----
  const handleFile = useCallback(async (file: File) => {
    setUploadErr(null);
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    if (ext !== "pdf") { setUploadErr("Solo file PDF supportati per l'Analisi Documento."); return; }
    if (file.size > MAX_SIZE_MB * 1024 * 1024) { setUploadErr(`File troppo grande (max ${MAX_SIZE_MB}MB).`); return; }
    try {
      const out = await api.upload<DocUploadOut>("/doc-analysis/upload", file);
      setDoc(out);
      setCurrentPage(1);
      setResult(null);
      setAllBoxes([]);
      setView("analyze");
    } catch (e: any) {
      setUploadErr(e.message || "Errore caricamento.");
    }
  }, []);

  // Paste globale (Ctrl+V) per "Incola file" — attivo solo nella intro view.
  useEffect(() => {
    if (view !== "intro") return;
    const onPaste = (e: ClipboardEvent) => {
      const files = e.clipboardData?.files;
      if (files && files.length > 0) {
        e.preventDefault();
        handleFile(files[0]);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [view, handleFile]);

  // ---- PDF viewer: carica immagine pagina (blob URL con auth) ----
  useEffect(() => {
    if (view !== "analyze" || !doc) return;
    let revoked = false;
    let blobUrl: string | null = null;
    setPageImgUrl(null);
    api.getBlobUrl(`/doc-analysis/${doc.file_id}/page/${currentPage}/image`).then((u) => {
      if (revoked) { URL.revokeObjectURL(u); return; }
      blobUrl = u;
      setPageImgUrl(u);
    }).catch(() => {});
    return () => { revoked = true; if (blobUrl) URL.revokeObjectURL(blobUrl); };
  }, [view, doc, currentPage]);

  // Box della pagina corrente: prima da allBoxes (dopo analyze), altrimenti fetch.
  useEffect(() => {
    if (view !== "analyze" || !doc) return;
    const cached = allBoxes.filter((b) => b.page === currentPage);
    if (cached.length > 0) { setPageBoxes(cached); return; }
    if (!extractBoxes) { setPageBoxes([]); return; }
    api.get<DocBox[]>(`/doc-analysis/${doc.file_id}/page/${currentPage}/elements?extract_images=${extractImages}&extract_headers=${extractHeaders}&extract_footers=${extractFooters}&extract_tables=${tables !== "nessuno"}`)
      .then(setPageBoxes).catch(() => setPageBoxes([]));
  }, [view, doc, currentPage, allBoxes, extractBoxes, extractImages, extractHeaders, extractFooters, tables]);

  // ---- Esegui analisi ----
  const runAnalyze = async () => {
    if (!doc || !selAgentId) { setErr("Seleziona un agente e carica un documento."); return; }
    setBusy(true); setErr(null); setResult(null);
    try {
      const r = await api.post<AnalyzeResult>(`/doc-analysis/${doc.file_id}/analyze`, {
        agent_id: selAgentId,
        response_format: responseFormat,
        pages,
        extract_images: extractImages,
        extract_headers: extractHeaders,
        extract_footers: extractFooters,
        extract_bounding_boxes: extractBoxes,
        tables,
        annotate_images: annotateImages,
        confidence_scores: confidenceScores,
      });
      setResult(r);
      setAllBoxes(r.boxes);
      // Vai alla prima pagina analizzata.
      if (r.pages_analyzed.length > 0) setCurrentPage(r.pages_analyzed[0]);
    } catch (e: any) {
      setErr(e.message || "Errore analisi.");
    }
    setBusy(false);
  };

  const reset = () => {
    setView("intro"); setDoc(null); setResult(null); setAllBoxes([]);
    setPageBoxes([]); setPageImgUrl(null); setErr(null); setUploadErr(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const toggleType = (t: string) => {
    setVisibleTypes((s) => {
      const n = new Set(s);
      if (n.has(t)) n.delete(t); else n.add(t);
      return n;
    });
  };

  const selAgent = agents.find((a) => a.id === selAgentId) || null;
  const fmt = RESPONSE_FORMATS.find((f) => f.id === responseFormat)!;

  // ===================== VISTA INTRO (schermata 1) =====================
  if (view === "intro") {
    return (
      <div className="h-full flex flex-col overflow-y-auto text-slate-200">
        <input ref={fileInputRef} type="file" accept=".pdf,application/pdf" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />

        {/* Header */}
        <header className="flex justify-between items-center px-6 py-4 border-b border-slate-800 bg-slate-900/40 shrink-0">
          <h1 className="text-xl font-semibold text-white tracking-tight">Intelligenza dei Documenti</h1>
          <button onClick={() => setShowDocs(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-300 bg-slate-900 border border-slate-700 rounded-md hover:bg-slate-800 transition-colors">
            <IExternal className="text-slate-500" /> Documentazione Document AI
          </button>
        </header>

        {/* Main */}
        <main className="flex-grow flex flex-col items-center justify-center p-6">
          <div className="max-w-2xl w-full text-center space-y-8">
            {/* Illustrazione: tre documenti sovrapposti */}
            <div className="flex justify-center items-end gap-2 mb-8 relative h-32">
              <div className="absolute w-16 h-20 bg-indigo-500 rounded-md shadow-md transform -rotate-12 -translate-x-12 translate-y-4 flex flex-col items-center justify-center p-2">
                <div className="w-full h-1 bg-white opacity-50 mb-1 rounded" />
                <div className="w-full h-1 bg-white opacity-50 mb-1 rounded" />
                <div className="w-3/4 h-1 bg-white opacity-50 rounded" />
              </div>
              <div className="absolute w-16 h-20 bg-rose-500 rounded-md shadow-lg z-10 flex items-center justify-center">
                <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24"><path d="M9 12h6m-6 4h6m2 5H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5.586a1 1 0 0 1 .707.293l5.414 5.414a1 1 0 0 1 .293.707V19a2 2 0 0 1-2 2z" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </div>
              <div className="absolute w-16 h-20 bg-cyan-400 rounded-md shadow-md transform rotate-12 translate-x-12 translate-y-4 flex items-center justify-center overflow-hidden p-2">
                <div className="bg-white bg-opacity-30 rounded w-full h-full flex items-center justify-center relative overflow-hidden">
                  <div className="absolute bottom-0 w-full h-1/2 bg-white bg-opacity-40" style={{ clipPath: "polygon(0 100%, 0 50%, 50% 10%, 100% 60%, 100% 100%)" }} />
                  <div className="absolute top-2 right-2 w-2 h-2 bg-white rounded-full opacity-60" />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="text-3xl font-bold text-white tracking-tight">Estrai il testo dai tuoi documenti</h2>
              <p className="text-base text-slate-400">
                Max {MAX_DOCS} documenti <span className="mx-1">•</span> {MAX_SIZE_MB}MB ciascuno <span className="mx-1">•</span> PDF e altro
              </p>
            </div>

            <div className="flex flex-col items-center gap-4 pt-4">
              <div className="flex flex-row items-center gap-3">
                <button onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center px-6 py-2.5 border border-transparent text-sm font-medium rounded-md shadow-sm mira-grad hover:brightness-110 transition-colors">
                  Carica file
                </button>
                <button onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-6 py-2.5 border border-slate-700 text-sm font-medium rounded-md text-slate-300 bg-slate-900 hover:bg-slate-800 transition-colors">
                  Incolla file
                  <kbd className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-slate-800 text-slate-400 border border-slate-700">Ctrl+V</kbd>
                </button>
              </div>
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files[0]; if (f) handleFile(f); }}
                className={`w-full rounded-xl border-2 border-dashed py-6 transition cursor-pointer ${dragOver ? "border-indigo-500 bg-indigo-500/5" : "border-slate-800 hover:border-slate-700"}`}
                onClick={() => fileInputRef.current?.click()}
              >
                <p className="text-sm text-slate-400">oppure trascina e rilascia i file qui</p>
              </div>
              {uploadErr && <p className="text-sm text-rose-400">{uploadErr}</p>}
            </div>
          </div>
        </main>

        {/* Footer */}
        <footer className="pb-8 flex justify-center">
          <div className="bg-slate-900 border border-slate-800 rounded-full px-6 py-3 text-sm text-slate-400 max-w-3xl text-center">
            Hai bisogno di più?{" "}
            <button onClick={() => setShowCode(true)} className="text-white font-medium underline hover:text-slate-300 decoration-slate-600 underline-offset-2 transition-colors">
              Prova l'API
            </button>{" "}
            . Fino a 1.000 pagine per documento e 2.000 pagine al minuto.
          </div>
        </footer>

        {showDocs && <DocsModal onClose={() => setShowDocs(false)} />}
        {showCode && <CodeModal doc={null} format={fmt.label} agentName={selAgent?.name || ""} onClose={() => setShowCode(false)} />}
      </div>
    );
  }

  // ===================== VISTA ANALISI (schermata 2) =====================
  return (
    <div className="h-full flex flex-col overflow-hidden text-slate-200">
      <input ref={fileInputRef} type="file" accept=".pdf,application/pdf" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />

      {/* Top Navigation */}
      <header className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-900/60 shrink-0">
        <h1 className="text-xl font-semibold tracking-tight text-white">Intelligenza dei Documenti</h1>
        <div className="flex items-center space-x-2">
          <button onClick={() => fileInputRef.current?.click()}
            className="flex items-center px-3 py-1.5 text-sm font-medium text-slate-300 bg-slate-900 border border-slate-700 rounded-md hover:bg-slate-800 transition">
            <IPlus className="mr-1.5 text-slate-500" /> Aggiungi file
          </button>
          <button onClick={() => setShowCode(true)}
            className="flex items-center px-3 py-1.5 text-sm font-medium text-slate-300 bg-slate-900 border border-slate-700 rounded-md hover:bg-slate-800 transition">
            <ICode className="mr-1.5 text-slate-500" /> Codice
          </button>
          <button onClick={reset}
            className="flex items-center px-3 py-1.5 text-sm font-medium text-slate-300 bg-slate-900 border border-slate-700 rounded-md hover:bg-slate-800 transition">
            <IRefresh className="mr-1.5 text-slate-500" /> Ricomincia
          </button>
          <button onClick={runAnalyze} disabled={busy || !selAgentId || !doc}
            className="flex items-center px-4 py-1.5 text-sm font-medium mira-grad rounded-md hover:brightness-110 disabled:opacity-40 transition">
            <IPlay className="mr-1.5" /> {busy ? "Analisi…" : "Esegui"}
          </button>
        </div>
      </header>

      {err && <div className="px-4 py-2 text-sm text-rose-400 bg-rose-500/10 border-b border-rose-500/20">{err}</div>}

      <main className="flex flex-1 overflow-hidden">
        {/* LEFT: Document Viewer + bounding boxes */}
        <section className="w-1/2 flex flex-col border-r border-slate-800 bg-slate-900/20 shrink-0">
          {/* Document tab header */}
          <div className="flex items-center justify-between px-4 py-2 border-b border-slate-800 bg-slate-900/40 shrink-0">
            <div className="flex items-center text-sm font-medium text-slate-200 truncate">
              <svg className="w-4 h-4 mr-2 text-rose-400" fill="currentColor" viewBox="0 0 20 20"><path clipRule="evenodd" fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" /></svg>
              {doc?.filename || "documento.pdf"}
            </div>
            <div className="flex items-center text-xs text-slate-400">
              <ICheck className="w-4 h-4 mr-1 text-emerald-400" /> Caricato
            </div>
          </div>

          {/* PDF viewer toolbar */}
          <div className="flex items-center justify-center py-1.5 bg-slate-800 text-slate-300 border-b border-slate-700 shrink-0">
            <div className="flex items-center space-x-2 text-sm">
              <button onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={currentPage <= 1}
                className="p-1 hover:bg-slate-600 rounded text-slate-400 disabled:opacity-30">‹</button>
              <div className="flex items-center bg-slate-700 rounded px-2 py-0.5">
                <input value={currentPage}
                  onChange={(e) => { const v = parseInt(e.target.value, 10); if (!isNaN(v) && v >= 1 && doc && v <= doc.page_count) setCurrentPage(v); }}
                  className="w-6 bg-transparent text-center text-white border-none focus:ring-0 p-0 text-sm outline-none" />
                <span className="mx-1 text-slate-400">/ {doc?.page_count || 1}</span>
              </div>
              <button onClick={() => setCurrentPage((p) => Math.min(doc?.page_count || 1, p + 1))} disabled={currentPage >= (doc?.page_count || 1)}
                className="p-1 hover:bg-slate-600 rounded text-slate-400 disabled:opacity-30">›</button>
              <div className="w-px h-4 bg-slate-600 mx-2" />
              <button onClick={() => setZoom((z) => Math.max(0.5, z - 0.1))} className="p-1 hover:bg-slate-600 rounded">−</button>
              <span className="px-2 w-12 text-center">{Math.round(zoom * 100)}%</span>
              <button onClick={() => setZoom((z) => Math.min(2.5, z + 0.1))} className="p-1 hover:bg-slate-600 rounded">+</button>
            </div>
          </div>

          {/* Render area */}
          <div className="flex-1 overflow-auto bg-slate-800 p-6 flex justify-center relative">
            {!pageImgUrl ? (
              <div className="flex items-center justify-center w-full h-full text-slate-500 text-sm">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  Caricamento pagina…
                </div>
              </div>
            ) : (
              <div className="relative shadow-md" style={{ width: 600 * zoom }}>
                <img src={pageImgUrl} alt={`Pagina ${currentPage}`} className="block w-full h-auto select-none" draggable={false} />
                {/* Bounding boxes sovrapposti */}
                <div className="absolute inset-0">
                  {pageBoxes.filter((b) => visibleTypes.has(b.type)).map((b, i) => {
                    const c = colorFor(b.type);
                    return (
                      <button key={i}
                        onClick={() => setSelBox(b)}
                        onMouseEnter={() => setSelBox(b)}
                        title={b.content || b.label || b.type}
                        className="absolute border-2 rounded-sm transition hover:brightness-125"
                        style={{
                          left: `${b.x * 100}%`, top: `${b.y * 100}%`,
                          width: `${b.w * 100}%`, height: `${b.h * 100}%`,
                          borderColor: c, backgroundColor: `${c}22`,
                          boxShadow: `0 0 0 1px ${c}33`,
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Legend / filtra per tipo */}
          <div className="border-t border-slate-800 bg-slate-900/40 px-3 py-2 shrink-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-500 mr-1">Riquadri:</span>
              {BOX_TYPES.map((b) => {
                const active = visibleTypes.has(b.type);
                const count = pageBoxes.filter((x) => x.type === b.type).length;
                if (count === 0 && !active) return null;
                return (
                  <button key={b.type} onClick={() => toggleType(b.type)}
                    className={`inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs border transition ${active ? "border-slate-600 text-slate-200" : "border-slate-800 text-slate-600"}`}>
                    <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: b.color, opacity: active ? 1 : 0.3 }} />
                    {b.label}
                    {count > 0 && <span className="text-slate-500">({count})</span>}
                  </button>
                );
              })}
            </div>
            {selBox && (
              <div className="mt-2 p-2 rounded bg-slate-900/60 border border-slate-800 text-xs">
                <div className="flex items-center gap-2 mb-1">
                  <span className="px-1.5 py-0.5 rounded font-medium" style={{ backgroundColor: `${colorFor(selBox.type)}22`, color: colorFor(selBox.type) }}>{selBox.type}</span>
                  <span className="text-slate-500">Pagina {selBox.page}</span>
                  <button onClick={() => setSelBox(null)} className="ml-auto text-slate-500 hover:text-slate-300"><IClose /></button>
                </div>
                <p className="text-slate-300 break-words">{selBox.content || selBox.label || "(nessun contenuto testuale)"}</p>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT: Configuration + risultato */}
        <section className="w-1/2 flex flex-col bg-slate-900/20 overflow-y-auto">
          <div className="p-6 space-y-5">
            {/* Agente (sostituisce "Modello") */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-5">
              <div className="flex items-center">
                <label className="text-sm font-medium text-slate-300">Agente</label>
                <IHelp className="ml-1 text-slate-600" />
              </div>
              <div className="relative">
                <button onClick={() => setShowAgentList((v) => !v)}
                  className="inline-flex justify-between items-center w-64 rounded-md border border-slate-700 shadow-sm px-4 py-2 bg-slate-900 text-sm font-medium text-slate-200 hover:bg-slate-800 transition">
                  <div className="flex flex-col text-left">
                    <span className="font-semibold text-white">{selAgent ? selAgent.name : "Seleziona agente"}</span>
                    <span className="text-xs text-slate-500">{selAgent ? `${selAgent.model_provider}/${selAgent.model_name}` : "nessun agente"}</span>
                  </div>
                  <IChevron className="text-slate-400 -mr-1" />
                </button>
                {showAgentList && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setShowAgentList(false)} />
                    <div className="absolute right-0 top-12 z-20 w-64 bg-slate-900 border border-slate-700 rounded-lg shadow-xl py-1 animate-fadein">
                      {agents.length === 0 && <div className="px-3 py-3 text-sm text-slate-500">Nessun agente. Creane uno in «Agenti».</div>}
                      {agents.map((a) => (
                        <button key={a.id} onClick={() => { setSelAgentId(a.id); setShowAgentList(false); }}
                          className={`w-full text-left px-3 py-2 hover:bg-slate-800 transition ${a.id === selAgentId ? "bg-slate-800/60" : ""}`}>
                          <div className="text-sm font-medium text-slate-100">{a.name}</div>
                          <div className="text-xs text-slate-500">{a.model_provider}/{a.model_name}</div>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Formato della risposta */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-5">
              <div className="flex items-center">
                <label className="text-sm font-medium text-slate-300">Formato della risposta</label>
                <IHelp className="ml-1 text-slate-600" />
              </div>
              <div className="relative">
                <button onClick={() => setShowFormatList((v) => !v)}
                  className="inline-flex items-center px-3 py-1.5 border border-slate-700 shadow-sm text-sm font-medium rounded-md text-slate-200 bg-slate-900 hover:bg-slate-800 transition">
                  {fmt.label} <span className="ml-1 text-slate-500">▾</span>
                </button>
                {showFormatList && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setShowFormatList(false)} />
                    <div className="absolute right-0 top-11 z-20 w-72 bg-slate-900 border border-slate-700 rounded-lg shadow-xl py-1 animate-fadein">
                      {RESPONSE_FORMATS.map((f) => (
                        <button key={f.id} onClick={() => { setResponseFormat(f.id); setShowFormatList(false); }}
                          className={`w-full text-left px-3 py-2 hover:bg-slate-800 transition ${f.id === responseFormat ? "bg-slate-800/60" : ""}`}>
                          <div className="text-sm font-medium text-slate-100">{f.label}</div>
                          <div className="text-xs text-slate-500">{f.desc}</div>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Pagine */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-5">
              <div className="flex items-center">
                <label className="text-sm font-medium text-slate-300">Pagine</label>
                <IHelp className="ml-1 text-slate-600" />
              </div>
              <input value={pages} onChange={(e) => setPages(e.target.value)} placeholder='ad es. "1-4,8" (vuoto = tutte)'
                className="w-64 border-slate-700 rounded-md bg-slate-900 shadow-sm focus:border-indigo-500 focus:ring-indigo-500/30 sm:text-sm py-2 px-3 text-slate-200 outline-none placeholder-slate-600" />
            </div>

            {/* Estrai */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-5">
              <label className="text-sm font-medium text-slate-300">Estrai</label>
              <div className="flex rounded-md shadow-sm">
                <ExtractToggle label="Immagini" active={extractImages} onClick={() => setExtractImages((v) => !v)} first />
                <ExtractToggle label="Intestazione" active={extractHeaders} onClick={() => setExtractHeaders((v) => !v)} />
                <ExtractToggle label="Piè di pagina" active={extractFooters} onClick={() => setExtractFooters((v) => !v)} last />
              </div>
            </div>

            {/* Estrai riquadri di delimitazione (toggle switch) */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-5">
              <div className="flex items-center">
                <label className="text-sm font-medium text-slate-300">Estrai Riquadri di Delimitazione</label>
                <IHelp className="ml-1 text-slate-600" />
              </div>
              <ToggleSwitch checked={extractBoxes} onChange={() => setExtractBoxes((v) => !v)} />
            </div>

            {/* Estrai tabelle */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-5">
              <div className="flex items-center">
                <label className="text-sm font-medium text-slate-300">Estrai tabelle</label>
                <IHelp className="ml-1 text-slate-600" />
              </div>
              <select value={tables} onChange={(e) => setTables(e.target.value)}
                className="w-48 pl-3 pr-8 py-2 text-sm border-slate-700 bg-slate-900 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 rounded-md shadow-sm text-slate-200">
                <option value="markdown_inline">Markdown inline</option>
                <option value="nessuno">Nessuno</option>
              </select>
            </div>

            {/* Annota immagini */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-5">
              <div className="flex items-center">
                <label className="text-sm font-medium text-slate-300">Annota immagini</label>
                <IHelp className="ml-1 text-slate-600" />
              </div>
              <button onClick={() => setAnnotateImages((v) => !v)}
                className="inline-flex items-center px-3 py-1.5 border border-slate-700 shadow-sm text-sm font-medium rounded-md text-slate-200 bg-slate-900 hover:bg-slate-800 transition">
                {annotateImages ? "Attivo" : "Aggiungi"} <span className="ml-1 text-slate-500">{annotateImages ? "✓" : "+"}</span>
              </button>
            </div>

            {/* Punteggi di confidenza */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-5">
              <div className="flex items-center">
                <label className="text-sm font-medium text-slate-300">Punteggi di confidenza</label>
                <IHelp className="ml-1 text-slate-600" />
              </div>
              <select value={confidenceScores} onChange={(e) => setConfidenceScores(e.target.value)}
                className="w-32 pl-3 pr-8 py-2 text-sm border-slate-700 bg-slate-900 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 rounded-md shadow-sm text-slate-200">
                <option value="nessuno">Nessuno</option>
                <option value="basso">Basso</option>
                <option value="medio">Medio</option>
                <option value="alto">Alto</option>
              </select>
            </div>
          </div>

          {/* Footer info + link API */}
          <div className="px-6 pb-4 pt-2">
            <p className="text-sm text-slate-500">
              Funzionalità aggiuntive disponibili{" "}
              <button onClick={() => setShowCode(true)} className="text-slate-300 underline decoration-slate-600 underline-offset-2 hover:text-white inline-flex items-center">
                tramite l'API Document AI <IExternal className="ml-1" />
              </button>.
            </p>
          </div>

          {/* Risultato analisi */}
          <div className="border-t border-slate-800 p-6 bg-[#050507]/40">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-200 uppercase tracking-wider">Risultato</h3>
              {result && (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="flex items-center gap-1"><IPlay className="w-3 h-3" /> {result.trace.length} step</span>
                  <span>• {result.pages_analyzed.length} pagine</span>
                  <span>• {result.boxes.length} riquadri</span>
                </div>
              )}
            </div>
            {!result && !busy && (
              <div className="text-sm text-slate-600 py-6 text-center">
                Configura le opzioni e premi <span className="text-slate-300 font-medium">Esegui</span> per avviare l'analisi con l'agente selezionato.
              </div>
            )}
            {busy && (
              <div className="flex items-center gap-2 text-slate-400 text-sm py-6">
                <span className="inline-flex gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" style={{ animationDelay: "0.2s" }} />
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" style={{ animationDelay: "0.4s" }} />
                </span>
                esecuzione agente…
              </div>
            )}
            {result && (
              <div className="space-y-3">
                <pre className="text-sm text-slate-200 whitespace-pre-wrap font-sans bg-slate-900/60 rounded-lg p-4 border border-slate-800 max-h-[40vh] overflow-auto">{result.answer}</pre>
                {result.trace.length > 0 && (
                  <details>
                    <summary className="text-xs text-slate-500 cursor-pointer hover:text-slate-400">Trace ({result.trace.length} step)</summary>
                    <pre className="text-xs mt-2 bg-slate-900/60 rounded-lg p-3 border border-slate-800 overflow-auto max-h-60 text-slate-400">{JSON.stringify(result.trace, null, 2)}</pre>
                  </details>
                )}
              </div>
            )}
          </div>
        </section>
      </main>

      {showDocs && <DocsModal onClose={() => setShowDocs(false)} />}
      {showCode && <CodeModal doc={doc} format={fmt.label} agentName={selAgent?.name || ""} onClose={() => setShowCode(false)} />}
    </div>
  );
}

// ---- Sottocomponenti ----

function ExtractToggle({ label, active, onClick, first, last }: { label: string; active: boolean; onClick: () => void; first?: boolean; last?: boolean }) {
  return (
    <button onClick={onClick} type="button"
      className={`inline-flex items-center px-4 py-2 text-sm font-medium border transition ${first ? "rounded-l-md" : ""} ${last ? "rounded-r-md" : ""} ${
        active
          ? "text-emerald-300 bg-emerald-500/15 border-emerald-500/40"
          : "text-slate-500 bg-slate-900 border-slate-700 hover:bg-slate-800"
      }`}>
      {label}
    </button>
  );
}

function ToggleSwitch({ checked, onChange }: { checked: boolean; onChange: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={onChange}
      className={`relative inline-flex h-5 w-10 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${checked ? "bg-emerald-500" : "bg-slate-600"}`}>
      <span className={`${checked ? "translate-x-5" : "translate-x-0"} pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition`} />
    </button>
  );
}

function DocsModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fadein" onClick={onClose}>
      <div className="w-full max-w-2xl bg-slate-900 rounded-xl shadow-2xl border border-slate-700 overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <h2 className="text-lg font-semibold text-white">Documentazione Document AI</h2>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-300"><IClose /></button>
        </div>
        <div className="p-6 space-y-4 text-sm text-slate-300 leading-relaxed">
          <p><span className="text-white font-medium">Analisi Documento</span> permette di estrarre testo, immagini, tabelle ed entità da un PDF usando uno dei tuoi agenti.</p>
          <ul className="list-disc pl-5 space-y-1.5 text-slate-400">
            <li><span className="text-slate-200">Carica file</span> o trascina un PDF nell'area (max {MAX_SIZE_MB}MB).</li>
            <li><span className="text-slate-200">Agente</span>: scegli quale dei tuoi agenti esegue l'analisi.</li>
            <li><span className="text-slate-200">Formato della risposta</span>: 7 modalità (Builder Visuale, Codice, Dati strutturati, Risposta elenco, Classificazione, Risposta semplice, Estrazione di identità).</li>
            <li><span className="text-slate-200">Pagine</span>: range tipo <code className="text-indigo-300">1-4,8</code> (vuoto = tutte).</li>
            <li><span className="text-slate-200">Estrai</span>: immagini, intestazioni, piè di pagina.</li>
            <li><span className="text-slate-200">Riquadri di delimitazione</span>: evidenzia nel documento gli elementi individuati, categorizzati per tipo (testo, immagini, date, entità, intestazioni, piè di pagina, tabelle, codice).</li>
          </ul>
          <p className="text-slate-500 text-xs">L'agente usa i suoi tool (search_kb, web_search, ecc.) e le sue istruzioni. Il testo del documento viene fornito come contesto.</p>
        </div>
      </div>
    </div>
  );
}

function CodeModal({ doc, format, agentName, onClose }: { doc: DocUploadOut | null; format: string; agentName: string; onClose: () => void }) {
  const fileId = doc?.file_id || "<file_id>";
  const code = `# 1) Carica il PDF
curl -X POST ${location.origin}/api/doc-analysis/upload \\
  -H "Authorization: Bearer $TOKEN" \\
  -F "file=@documento.pdf"

# -> {"file_id":"${fileId}","filename":"documento.pdf","page_count":N,"file_size":...}

# 2) Esegui l'analisi con un agente
curl -X POST ${location.origin}/api/doc-analysis/${fileId}/analyze \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "agent_id": <id_agente>,
    "response_format": "estrazione_identita",
    "pages": "1-4,8",
    "extract_images": true,
    "extract_headers": true,
    "extract_footers": true,
    "extract_bounding_boxes": true,
    "tables": "markdown_inline",
    "annotate_images": false,
    "confidence_scores": "nessuno"
  }'

# 3) Anteprima pagina (PNG)
curl ${location.origin}/api/doc-analysis/${fileId}/page/1/image \\
  -H "Authorization: Bearer $TOKEN" --output page1.png

# Python (requests)
import requests
r = requests.post("${location.origin}/api/doc-analysis/${fileId}/analyze",
    headers={"Authorization": f"Bearer {TOKEN}"},
    json={"agent_id": 1, "response_format": "estrazione_identita",
          "pages": "", "extract_bounding_boxes": True})
print(r.json()["answer"])`;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fadein" onClick={onClose}>
      <div className="w-full max-w-3xl bg-slate-900 rounded-xl shadow-2xl border border-slate-700 overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-white">API Document AI</h2>
            <p className="text-xs text-slate-500 mt-0.5">Esempio di chiamata {agentName ? `· agente: ${agentName}` : ""} {format ? `· formato: ${format}` : ""}</p>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-300"><IClose /></button>
        </div>
        <div className="p-6">
          <pre className="text-xs text-slate-300 font-mono bg-[#050507]/60 rounded-lg p-4 border border-slate-800 overflow-auto max-h-[60vh] whitespace-pre-wrap">{code}</pre>
        </div>
      </div>
    </div>
  );
}
