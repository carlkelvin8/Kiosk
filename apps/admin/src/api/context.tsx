import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { SupabaseAdminApi } from "./supabase";
import { DemoAdminApi } from "./demo";
import { canEditRole, type AdminApi, type Profile } from "./types";

export function createApi(): AdminApi {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  return url && key ? new SupabaseAdminApi(url, key) : new DemoAdminApi();
}

interface Auth { api: AdminApi; me: Profile | null; ready: boolean; canEdit: boolean; isDev: boolean; setMe(p: Profile | null): void }
const Ctx = createContext<Auth | null>(null);
export const useAuth = () => { const c = useContext(Ctx); if (!c) throw new Error("no auth"); return c; };

export function AuthProvider({ api, children }: { api: AdminApi; children: ReactNode }) {
  const [me, setMe] = useState<Profile | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => { api.session().then(setMe).catch(() => setMe(null)).finally(() => setReady(true)); }, [api]);
  return <Ctx.Provider value={{ api, me, ready, canEdit: canEditRole(me?.role), isDev: me?.role === "developer", setMe }}>{children}</Ctx.Provider>;
}

/** Loads data, refreshes on an interval, exposes reload. Keeps stale data on screen if a refresh fails. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = [], everyMs = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn); fnRef.current = fn;
  const reload = useCallback(async () => {
    try { setData(await fnRef.current()); setError(""); } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }, []);
  useEffect(() => {
    let live = true; setLoading(true);
    void reload();
    const id = everyMs ? setInterval(() => { if (live) void reload(); }, everyMs) : undefined;
    return () => { live = false; if (id) clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload, everyMs, ...deps]);
  return { data, error, loading, reload };
}
