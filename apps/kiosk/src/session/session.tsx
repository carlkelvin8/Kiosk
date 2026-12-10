import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DEFAULT_COLOR_ID, colorById, type Audience, type CatalogSource } from "../catalog";
import type { CameraService, FaceCheck } from "../camera/types";
import type { HairstylePreviewProvider } from "../provider/types";
import type { Printer, ShareService } from "../services";
import type { Lang } from "../i18n";
import type { SessionLog } from "../api/adapters";

export const PREVIEW_DEBOUNCE_MS = 700;
export type Screen = "welcome" | "privacy" | "audience" | "scan" | "gallery" | "result";
export type PreviewStatus = "idle" | "loading" | "ready" | "error" | "unavailable";

export interface Deps {
  provider: HairstylePreviewProvider;
  catalog: CatalogSource;
  camera: CameraService;
  detector: () => FaceCheck;
  share: ShareService;
  printer: Printer;
  sessions: SessionLog;
}

export interface SessionState {
  screen: Screen; lang: Lang; consent: boolean;
  styleId: string | null; colorId: string; audience: Audience;
  photoUrl: string | null; previewUrl: string | null; previewStatus: PreviewStatus;
  shareUrl: string | null; printed: boolean; sentToPhone: boolean;
}
const initial: SessionState = {
  screen: "welcome", lang: "en", consent: false, styleId: null, colorId: DEFAULT_COLOR_ID, audience: "all",
  photoUrl: null, previewUrl: null, previewStatus: "idle", shareUrl: null, printed: false, sentToPhone: false,
};

export interface Session {
  state: SessionState; deps: Deps;
  go(s: Screen): void; setLang(l: Lang): void; agree(): void;
  attachStream(s: MediaStream | null): void; capture(blob: Blob): void;
  selectStyle(id: string): void; selectColor(id: string): void; selectAudience(a: Audience): void; retry(): void;
  retake(): void; shareToPhone(): Promise<void>; markPrinted(): void; getPreviewBlob(): Blob | null;
  /** Wipe every trace of the customer: photo, preview, selections, camera. Back to Welcome. */
  wipe(): void;
}
const Ctx = createContext<Session | null>(null);
export const useSession = () => { const s = useContext(Ctx); if (!s) throw new Error("no session"); return s; };

export function SessionProvider({ deps, children }: { deps: Deps; children: ReactNode }) {
  const [state, setState] = useState<SessionState>(initial);
  // Customer data lives only in these refs and in React state: never in any storage.
  const photo = useRef<Blob | null>(null);
  const preview = useRef<Blob | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const cleanups = useRef<Array<() => void>>([]);
  const gen = useRef(0);
  const epoch = useRef(0); // bumped when a customer's data is wiped; late async results from the previous customer are dropped
  const prevPreview = useRef<string | null>(null);
  const stateRef = useRef(initial);
  const startedAt = useRef<number | null>(null);

  const track = (url: string) => { cleanups.current.push(() => URL.revokeObjectURL(url)); return url; };
  const stopStream = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
  const runCleanups = () => { cleanups.current.forEach((f) => f()); cleanups.current = []; };

  const wipe = useCallback(() => {
    // Log an anonymous event (no image, no personal data) for sessions where the customer consented.
    const c = stateRef.current;
    if (c.consent && startedAt.current) {
      deps.sessions.log({
        startedAt: new Date(startedAt.current).toISOString(), endedAt: new Date().toISOString(),
        styleId: c.styleId, colorHex: c.styleId ? colorById(c.colorId).hex : null,
        printed: c.printed, sentToPhone: c.sentToPhone,
      });
    }
    startedAt.current = null;
    gen.current++; epoch.current++;
    stopStream(); runCleanups();
    photo.current = null; preview.current = null; prevPreview.current = null;
    setState(initial);
  }, [deps.sessions]);

  const go = useCallback((screen: Screen) => {
    if (screen === "welcome") return wipe();
    if (screen !== "scan") stopStream();
    setState((s) => ((screen === "scan" || screen === "audience") && !s.consent ? { ...s, screen: "privacy" } : { ...s, screen }));
  }, [wipe]);

  const generate = useCallback(async (styleId: string, colorId: string) => {
    const blob = photo.current; if (!blob) return;
    const id = ++gen.current;
    setState((s) => ({ ...s, previewStatus: "loading" }));
    try {
      const c = colorById(colorId);
      const out = await deps.provider.generate({ photo: blob, styleId, colorHex: c.hex, colorName: c.code ? `${c.hint} (salon dye ${c.code})` : c.hint });
      if (id !== gen.current) return; // stale or wiped
      preview.current = out;
      const url = track(URL.createObjectURL(out));
      if (prevPreview.current) URL.revokeObjectURL(prevPreview.current); // free the superseded preview now
      prevPreview.current = url;
      setState((s) => ({ ...s, previewUrl: url, previewStatus: "ready", shareUrl: null }));
    } catch (e) {
      if (id !== gen.current) return;
      const outOfCredits = (e as { status?: number } | null)?.status === 402; // monthly AI allowance used up: retrying won't help
      setState((s) => ({ ...s, previewStatus: outOfCredits || !navigator.onLine ? "unavailable" : "error" }));
    }
  }, [deps.provider]);

  // Regenerate (debounced) whenever selection changes while a photo exists.
  stateRef.current = state;
  const { photoUrl, styleId, colorId } = state;
  const inFlow = state.screen === "gallery" || state.screen === "result";
  useEffect(() => {
    if (!photoUrl || !styleId || !inFlow) return;
    // Every generation is a paid AI call: wait until the customer stops tapping before spending one.
    const t = setTimeout(() => void generate(styleId, colorId), PREVIEW_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [photoUrl, styleId, colorId, inFlow, generate]);

  useEffect(() => () => { stopStream(); runCleanups(); }, []);

  // Action identities are stable (they read live state through stateRef), so effects
  // that depend on them never re-run just because the session state changed.
  const actions = useMemo(() => ({
    deps, go, wipe,
    setLang: (lang: Lang) => setState((s) => ({ ...s, lang })),
    agree: () => { startedAt.current = Date.now(); setState((s) => ({ ...s, consent: true, screen: "audience" })); },
    attachStream: (s: MediaStream | null) => { stream.current = s; },
    capture: (blob: Blob) => {
      stopStream();
      photo.current = blob;
      const url = track(URL.createObjectURL(blob));
      setState((s) => ({ ...s, photoUrl: url, previewUrl: null, previewStatus: "idle", screen: "gallery" }));
    },
    retake: () => {
      gen.current++; epoch.current++; stopStream();
      const c = stateRef.current;
      if (c.photoUrl) URL.revokeObjectURL(c.photoUrl);
      if (prevPreview.current) URL.revokeObjectURL(prevPreview.current);
      photo.current = null; preview.current = null; prevPreview.current = null;
      setState((s) => ({ ...s, photoUrl: null, previewUrl: null, previewStatus: "idle", shareUrl: null, screen: "scan" }));
    },
    // A changed selection invalidates the shown preview immediately (no stale "After" image under a new name).
    selectStyle: (styleId: string) => setState((s) => s.styleId === styleId ? s : ({ ...s, styleId, previewStatus: s.photoUrl ? "loading" : s.previewStatus })),
    selectColor: (colorId: string) => setState((s) => s.colorId === colorId ? s : ({ ...s, colorId, previewStatus: s.photoUrl ? "loading" : s.previewStatus })),
    selectAudience: (audience: Audience) => setState((s) => ({ ...s, audience })),
    retry: () => { const c = stateRef.current; if (c.styleId) void generate(c.styleId, c.colorId); },
    getPreviewBlob: () => preview.current,
    markPrinted: () => setState((s) => ({ ...s, printed: true })),
    shareToPhone: async () => {
      const blob = preview.current; if (!blob) return;
      const mine = epoch.current;
      const r = await deps.share.share(blob);
      if (mine !== epoch.current) { r.dispose?.(); return; } // the customer left while this uploaded: nothing may carry over
      if (r.dispose) cleanups.current.push(r.dispose);
      setState((s) => ({ ...s, shareUrl: r.url, sentToPhone: true }));
    },
  }), [deps, go, wipe, generate]);
  const api = useMemo<Session>(() => ({ state, ...actions }), [state, actions]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
