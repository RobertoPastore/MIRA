import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from "react";
import { api, getToken, setToken } from "./api";

export interface User { id: number; username: string; email: string; }
export interface KeysStatus {
  openai: { configured: boolean };
  anthropic: { configured: boolean };
  gemini: { configured: boolean };
  ollama: { configured: boolean; base_url: string };
}

interface AuthCtx {
  user: User | null;
  loading: boolean;
  keysStatus: KeysStatus | null;
  refreshKeys: () => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

const Ctx = createContext<AuthCtx>(null as any);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [keysStatus, setKeysStatus] = useState<KeysStatus | null>(null);

  const refreshKeys = useCallback(async () => {
    if (!getToken()) return;
    try { const r = await api.get<KeysStatus>("/settings/keys/status"); setKeysStatus(r); }
    catch { setKeysStatus(null); }
  }, []);

  useEffect(() => {
    if (getToken()) {
      Promise.all([api.get<User>("/auth/me"), api.get<KeysStatus>("/settings/keys/status")])
        .then(([u, k]) => { setUser(u); setKeysStatus(k); })
        .catch(() => setToken(null))
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const login = async (username: string, password: string) => {
    const r = await api.post<{ access_token: string; user: User }>("/auth/login", { username, password });
    setToken(r.access_token); setUser(r.user); refreshKeys();
  };
  const register = async (username: string, email: string, password: string) => {
    const r = await api.post<{ access_token: string; user: User }>("/auth/register", { username, email, password });
    setToken(r.access_token); setUser(r.user); refreshKeys();
  };
  const logout = () => { setToken(null); setUser(null); setKeysStatus(null); };

  return <Ctx.Provider value={{ user, loading, keysStatus, refreshKeys, login, register, logout }}>{children}</Ctx.Provider>;
}
