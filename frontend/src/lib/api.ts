// Client API minimalista. BASE via VITE_API_BASE (default "/api" per il proxy Vite).
const BASE = import.meta.env.VITE_API_BASE || "/api";

export function getToken(): string | null {
  return localStorage.getItem("token");
}

export function setToken(t: string | null) {
  if (t) localStorage.setItem("token", t);
  else localStorage.removeItem("token");
}

async function req<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(opts.headers as Record<string, string>),
  };
  const tok = getToken();
  if (tok) headers["Authorization"] = `Bearer ${tok}`;
  const res = await fetch(`${BASE}${path}`, { ...opts, headers });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const j = await res.json();
      if (Array.isArray(j.detail)) {
        msg = j.detail.map((e: any) => e.msg).join(", ");
      } else {
        msg = j.detail || msg;
      }
    } catch {}
    throw new Error(msg);
  }
  if (res.status === 204) return undefined as T;
  const ct = res.headers.get("content-type") || "";
  if (ct.includes("application/json")) return (await res.json()) as T;
  return (await res.text()) as unknown as T;
}

export const api = {
  get: <T>(p: string) => req<T>(p),
  post: <T>(p: string, body?: unknown) => req<T>(p, { method: "POST", body: JSON.stringify(body ?? {}) }),
  patch: <T>(p: string, body?: unknown) => req<T>(p, { method: "PATCH", body: JSON.stringify(body ?? {}) }),
  del: <T>(p: string) => req<T>(p, { method: "DELETE" }),
  // Richiesta binaria (download file).
  postBlob: async (p: string, body: unknown) => {
    const res = await fetch(`${BASE}${p}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken() || ""}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.blob();
  },
  // Upload file (multipart/form-data).
  upload: async <T>(p: string, file: File, data?: Record<string, string | number>) => {
    const fd = new FormData();
    fd.append("file", file);
    if (data) {
      for (const [key, value] of Object.entries(data)) {
        fd.append(key, String(value));
      }
    }
    const res = await fetch(`${BASE}${p}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${getToken() || ""}` },
      body: fd,
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const j = await res.json();
        if (Array.isArray(j.detail)) {
          msg = j.detail.map((e: any) => e.msg).join(", ");
        } else {
          msg = j.detail || msg;
        }
      } catch {}
      throw new Error(msg);
    }
    return res.json() as Promise<T>;
  },
  // GET binario con auth (es. immagini renderizzate). Restituisce un blob URL.
  getBlobUrl: async (p: string) => {
    const res = await fetch(`${BASE}${p}`, {
      headers: { Authorization: `Bearer ${getToken() || ""}` },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },
};
