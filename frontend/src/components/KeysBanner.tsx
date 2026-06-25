import { Link } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { Badge } from "./ui";

/** Banner di avviso chiavi API: mostra quali provider sono pronti e quali no. */
export function KeysBanner() {
  const { keysStatus } = useAuth();
  if (!keysStatus) return null;

  const all = [
    { name: "OpenAI", on: keysStatus.openai.configured },
    { name: "Anthropic", on: keysStatus.anthropic.configured },
    { name: "Gemini", on: keysStatus.gemini.configured },
    { name: "Ollama", on: keysStatus.ollama.configured },
  ];
  const ready = all.filter((p) => p.on).length;
  if (ready === 0) {
    return (
      <Link to="/settings" className="block">
        <div className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-300 flex items-center justify-between hover:bg-amber-500/15 transition">
          <span>Nessun provider LLM configurato. Per usare gli agenti devi inserire almeno una chiave API.</span>
          <span className="text-amber-200 font-medium">Configura →</span>
        </div>
      </Link>
    );
  }
  return (
    <div className="mb-4 flex items-center gap-2 flex-wrap text-xs text-slate-400">
      <span className="text-slate-500">Provider pronti:</span>
      {all.map((p) => (
        <Badge key={p.name} tone={p.on ? "green" : "slate"}>
          <span className={`w-1.5 h-1.5 rounded-full ${p.on ? "bg-emerald-400" : "bg-slate-500"}`} />
          {p.name}
        </Badge>
      ))}
      <Link to="/settings" className="text-indigo-400 hover:text-indigo-300 ml-1">gestisci</Link>
    </div>
  );
}
