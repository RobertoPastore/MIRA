import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { Agent } from "../lib/types";
import { PrimaryButton, Card, PageHeader, Badge, EmptyState } from "../components/ui";
import { IconLink, IconTrash } from "../components/icons";

export default function MultiagentPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [sel, setSel] = useState<Agent | null>(null);
  const [linked, setLinked] = useState<number[]>([]);
  const [msg, setMsg] = useState("");

  const load = () => api.get<Agent[]>("/agents").then(setAgents);
  useEffect(() => { load(); }, []);
  useEffect(() => { if (sel) setLinked(sel.linked_agent_ids); }, [sel]);

  const save = async () => {
    if (!sel) return;
    await api.patch(`/agents/${sel.id}`, { linked_agent_ids: linked });
    setMsg("Collegamenti salvati."); load(); setTimeout(() => setMsg(""), 2500);
  };

  return (
    <div>
      <PageHeader title="Multi-agent" subtitle="Collega più agenti: l'agente radice può delegare sotto-task agli agenti collegati (handoff)." icon={<IconLink />} />
      <div className="grid grid-cols-2 gap-5">
        <Card title="Agente radice">
          {agents.length === 0 ? <EmptyState text="Crea prima un agente." /> : (
            <div className="space-y-1.5">
              {agents.map((a) => (
                <button key={a.id} onClick={() => setSel(a)}
                  className={`w-full text-left p-3 rounded-lg border transition ${sel?.id === a.id ? "border-emerald-500/40 bg-emerald-500/10" : "border-slate-800 hover:bg-slate-800/30"}`}>
                  <div className="flex justify-between"><span className="text-sm font-medium text-slate-100">{a.name}</span><Badge tone="indigo">{a.model_provider}</Badge></div>
                </button>
              ))}
            </div>
          )}
        </Card>
        <Card title="Collega a (handoff)">
          {!sel ? <EmptyState text="Seleziona un agente radice." /> : (
            <>
              <div className="space-y-1.5 mb-4">
                {agents.filter((a) => a.id !== sel.id).map((a) => (
                  <label key={a.id} className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition ${linked.includes(a.id) ? "border-emerald-500/40 bg-emerald-500/10" : "border-slate-800 hover:bg-slate-800/30"}`}>
                    <input type="checkbox" className="accent-emerald-500" checked={linked.includes(a.id)} onChange={(e) => setLinked(e.target.checked ? [...linked, a.id] : linked.filter((x) => x !== a.id))} />
                    <span className="text-sm text-slate-100 flex-1">{a.name}</span>
                    <Badge tone="slate">{a.model_name}</Badge>
                  </label>
                ))}
                {agents.filter((a) => a.id !== sel.id).length === 0 && <EmptyState text="Serve almeno un altro agente." />}
              </div>
              <PrimaryButton onClick={save}>Salva collegamenti</PrimaryButton>
              {msg && <span className="text-sm text-emerald-400 ml-3">{msg}</span>}
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
