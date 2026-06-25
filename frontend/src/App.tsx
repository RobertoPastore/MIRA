import { Routes, Route, NavLink, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "./lib/auth";
import { Button, Badge } from "./components/ui";
import { KeysBanner } from "./components/KeysBanner";
import { IconAgent, IconLink, IconRag, IconPlug, IconSparkles, IconFile, IconKey, IconScan } from "./components/icons";
import AuthPage from "./pages/AuthPage";
import AgentsPage from "./pages/AgentsPage";
import MultiagentPage from "./pages/MultiagentPage";
import RagPage from "./pages/RagPage";
import ConnectorsPage from "./pages/ConnectorsPage";
import SkillsPage from "./pages/SkillsPage";
import OutputsPage from "./pages/OutputsPage";
import SettingsPage from "./pages/SettingsPage";
import DocumentAnalysisPage from "./pages/DocumentAnalysisPage";

const NAV = [
  { to: "/agents", label: "Agenti", icon: IconAgent, desc: "Crea, configura e testa" },
  { to: "/multiagent", label: "Multi-agent", icon: IconLink, desc: "Collega agenti" },
  { to: "/rag", label: "RAG", icon: IconRag, desc: "Knowledge Base" },
  { to: "/doc-analysis", label: "Analisi Documento", icon: IconScan, desc: "Estrai dati dai PDF" },
  { to: "/connectors", label: "Connettori MCP", icon: IconPlug, desc: "Tool remoti" },
  { to: "/skills", label: "Skills", icon: IconSparkles, desc: "Da linguaggio naturale" },
  { to: "/outputs", label: "Output", icon: IconFile, desc: "Esporta formati" },
  { to: "/settings", label: "Impostazioni", icon: IconKey, desc: "Chiavi API" },
];

function Shell() {
  const { user, logout, keysStatus } = useAuth();
  const nav = useNavigate();
  const ready = keysStatus ? [keysStatus.openai, keysStatus.anthropic, keysStatus.gemini, keysStatus.ollama].filter((p) => p.configured).length : 0;

  return (
    <div className="flex h-full overflow-hidden text-slate-200 relative" style={{ backgroundColor: "#050507" }}>
      {/* Glow verde decorativo in alto a sinistra (riferimento auth) */}
      <div className="mira-glow" style={{ top: -60, left: 200 }} />

      {/* Sidebar — glassmorphism + logo Mira */}
      <aside className="w-64 shrink-0 glass-strong border-r border-white/5 flex flex-col relative z-10">
        <div className="px-5 pt-5 pb-4">
          <div className="flex items-center gap-2.5">
            <img src="/logo-mira.png" alt="MIRA" className="w-9 h-9 object-contain mira-logo" />
            <div className="leading-tight">
              <div className="text-[15px] font-semibold tracking-tight brand-grad">MIRA</div>
              <div className="text-[10px] text-slate-500 uppercase tracking-wider">Agentic RAG Platform</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-2.5 py-2 space-y-0.5 overflow-y-auto">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-lg px-3 py-2 transition-all ${isActive ? "bg-emerald-500/10 text-emerald-300 ring-1 ring-emerald-500/20" : "text-slate-400 hover:bg-white/5 hover:text-slate-200"}`
              }
            >
              <n.icon className="shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium leading-tight">{n.label}</div>
                <div className="text-[10px] text-slate-500 group-hover:text-slate-400 leading-tight">{n.desc}</div>
              </div>
            </NavLink>
          ))}
        </nav>

        <div className="px-3 py-3 border-t border-white/5 space-y-2">
          <div className="flex items-center justify-between text-xs px-2">
            <span className="text-slate-500">Provider</span>
            <Badge tone={ready === 0 ? "red" : ready < 2 ? "amber" : "green"}>{ready}/4</Badge>
          </div>
          <div className="flex items-center gap-2 px-2">
            <div className="w-7 h-7 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-xs font-semibold text-emerald-300">{user?.username?.[0]?.toUpperCase()}</div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-medium text-slate-200 truncate">{user?.username}</div>
              <div className="text-[10px] text-slate-500 truncate">{user?.email}</div>
            </div>
            <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => { logout(); nav("/"); }}>Esci</Button>
          </div>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-hidden">
          <Routes>
            <Route path="/agents" element={<AgentsPage />} />
            <Route path="/multiagent" element={<><div className="overflow-y-auto h-full"><div className="max-w-5xl mx-auto px-8 py-8"><KeysBanner /><MultiagentPage /></div></div></>} />
            <Route path="/rag" element={<RagPage />} />
            <Route path="/doc-analysis" element={<DocumentAnalysisPage />} />
            <Route path="/connectors" element={<ConnectorsPage />} />
            <Route path="/skills" element={<SkillsPage />} />
            <Route path="/outputs" element={<><div className="overflow-y-auto h-full"><div className="max-w-5xl mx-auto px-8 py-8"><OutputsPage /></div></div></>} />
            <Route path="/settings" element={<><div className="overflow-y-auto h-full"><div className="max-w-5xl mx-auto px-8 py-8"><SettingsPage /></div></div></>} />
            <Route path="*" element={<Navigate to="/agents" replace />} />
          </Routes>
      </main>
    </div>
  );
}

export default function App() {
  const { user, loading } = useAuth();
  if (loading) return (
    <div className="flex h-full flex-col items-center justify-center gap-3" style={{ backgroundColor: "#050507" }}>
      <img src="/logo-mira.png" alt="MIRA" className="w-16 h-16 object-contain mira-logo animate-pulse" />
      <div className="text-slate-500 text-sm">Caricamento…</div>
    </div>
  );
  if (!user) return <AuthPage />;
  return <Shell />;
}
