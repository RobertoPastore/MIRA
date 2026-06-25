import { useState } from "react";
import { useAuth } from "../lib/auth";

// Icona freccia (stile Mira): usata nel pulsante submit gradient verde.
const ArrowIcon = (p: React.SVGProps<SVGSVGElement>) => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" {...p}>
    <path d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export default function AuthPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      if (mode === "login") await login(username, password);
      else await register(username, email, password);
    } catch (e: any) {
      setErr(e.message || "Errore di autenticazione.");
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (m: "login" | "register") => {
    setMode(m);
    setErr("");
  };

  return (
    <div
      className="min-h-full w-full flex items-center justify-center px-6 py-12 relative overflow-hidden"
      style={{
        backgroundColor: "#050507",
        backgroundImage: "radial-gradient(circle at 50% 50%, #0f101a 0%, #050507 100%)",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      }}
    >
      {/* Sfondo: blob decorativi soft, coerenti col glow verde Mira */}
      <div className="absolute top-1/4 -left-32 w-96 h-96 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 -right-32 w-96 h-96 rounded-full bg-indigo-500/10 blur-3xl pointer-events-none" />

      <main className="w-full max-w-md relative">
        {/* Brand: logo Mira */}
        <div className="flex flex-col items-center mb-8">
          <img src="/logo-mira.png" alt="MIRA" className="w-28 h-28 object-contain mb-1 drop-shadow-[0_4px_20px_rgba(66,211,146,0.25)]" />
          <p className="text-[11px] text-slate-500 uppercase tracking-[0.25em]">Agentic RAG Platform</p>
        </div>

        {/* Glass card */}
        <div
          className="rounded-[40px] p-8 relative overflow-hidden"
          style={{
            background: "rgba(255,255,255,0.03)",
            backdropFilter: "blur(20px)",
            WebkitBackdropFilter: "blur(20px)",
            border: "1px solid rgba(255,255,255,0.08)",
            boxShadow: "0 8px 32px 0 rgba(0,0,0,0.8)",
          }}
        >
          {/* Glow corner verde (riferimento Mira) */}
          <div
            className="absolute -top-10 -left-10 w-32 h-32 pointer-events-none"
            style={{ background: "radial-gradient(circle, rgba(66,211,146,0.18) 0%, rgba(0,0,0,0) 70%)" }}
          />

          {/* Header */}
          <div className="text-center mb-7 relative">
            <h1 className="text-3xl font-semibold text-white mb-1">
              {mode === "login" ? "Bentornato" : "Crea il tuo account"}
            </h1>
            <p className="text-slate-400 text-sm">
              {mode === "login" ? "Accedi al tuo account" : "Registrati per iniziare"}
            </p>
          </div>

          {/* Toggle login/register (funzionale, stile pill) */}
          <div className="flex bg-white/5 rounded-2xl p-1 mb-6 border border-white/5">
            {(["login", "register"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => switchMode(m)}
                className={`flex-1 py-2.5 text-sm font-medium rounded-xl transition-all ${
                  mode === m
                    ? "bg-gradient-to-br from-emerald-400 to-indigo-500 text-black shadow-lg"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {m === "login" ? "Accedi" : "Registrati"}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="space-y-4">
            {/* Username */}
            <div className="relative">
              <label htmlFor="username" className="block text-xs text-slate-500 mb-1 ml-4">
                Nome utente
              </label>
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Inserisci username"
                required
                minLength={3}
                className="w-full px-5 py-4 rounded-2xl text-sm text-white transition-all outline-none placeholder-slate-600"
                style={{
                  background: "rgba(255,255,255,0.05)",
                  border: "1px solid rgba(255,255,255,0.1)",
                }}
                onFocus={(e) => (e.currentTarget.style.borderColor = "rgba(255,255,255,0.3)")}
                onBlur={(e) => (e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)")}
              />
            </div>

            {/* Email (solo register) */}
            {mode === "register" && (
              <div className="relative animate-fadein">
                <label htmlFor="email" className="block text-xs text-slate-500 mb-1 ml-4">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@email.com"
                  required
                  className="w-full px-5 py-4 rounded-2xl text-sm text-white transition-all outline-none placeholder-slate-600"
                  style={{
                    background: "rgba(255,255,255,0.05)",
                    border: "1px solid rgba(255,255,255,0.1)",
                  }}
                  onFocus={(e) => (e.currentTarget.style.borderColor = "rgba(255,255,255,0.3)")}
                  onBlur={(e) => (e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)")}
                />
              </div>
            )}

            {/* Password */}
            <div className="relative">
              <label htmlFor="password" className="block text-xs text-slate-500 mb-1 ml-4">
                Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={6}
                className="w-full px-5 py-4 rounded-2xl text-sm text-white transition-all outline-none placeholder-slate-600"
                style={{
                  background: "rgba(255,255,255,0.05)",
                  border: "1px solid rgba(255,255,255,0.1)",
                }}
                onFocus={(e) => (e.currentTarget.style.borderColor = "rgba(255,255,255,0.3)")}
                onBlur={(e) => (e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)")}
              />
            </div>

            {/* Errore */}
            {err && (
              <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
                {err}
              </div>
            )}

            {/* Pulsante submit: freccia gradient verde Mira */}
            <button
              type="submit"
              disabled={busy}
              className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl text-sm font-semibold text-black transition-transform hover:scale-[1.02] disabled:opacity-50 disabled:hover:scale-100"
              style={{
                background: "linear-gradient(135deg, #42d392 0%, #647eff 100%)",
                boxShadow: "0 4px 20px rgba(66,211,146,0.3)",
              }}
            >
              {busy ? (
                <span className="inline-flex gap-1">
                  <span className="w-2 h-2 rounded-full bg-black/60 animate-pulse" />
                  <span className="w-2 h-2 rounded-full bg-black/60 animate-pulse" style={{ animationDelay: "0.2s" }} />
                  <span className="w-2 h-2 rounded-full bg-black/60 animate-pulse" style={{ animationDelay: "0.4s" }} />
                </span>
              ) : (
                <>
                  {mode === "login" ? "Accedi" : "Crea account"}
                  <ArrowIcon />
                </>
              )}
            </button>
          </form>

          {/* Footer switch */}
          <div className="mt-7 text-center">
            <p className="text-sm text-slate-500">
              {mode === "login" ? "Non hai un account? " : "Hai già un account? "}
              <button
                type="button"
                onClick={() => switchMode(mode === "login" ? "register" : "login")}
                className="text-emerald-400 font-medium hover:underline"
              >
                {mode === "login" ? "Registrati" : "Accedi"}
              </button>
            </p>
          </div>
        </div>

        {/* Note footer */}
        <p className="text-center text-xs text-slate-600 mt-6">
          Single-user · MySQL · JWT · Le chiavi API si configurano dopo l'accesso.
        </p>
      </main>
    </div>
  );
}
