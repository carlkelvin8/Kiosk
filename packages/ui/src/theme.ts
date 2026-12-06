import { useSyncExternalStore } from "react";

export type Theme = "dark" | "light";
export const THEME_KEY = "hairappTheme";
const isTheme = (v: unknown): v is Theme => v === "dark" || v === "light";

export function readStoredTheme(): Theme | null {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return isTheme(v) ? v : null;
  } catch { return null; }
}

/** Order: ?theme= URL param (when allowed) > localStorage > dark. */
export function resolveTheme(opts: { allowUrl?: boolean } = {}): Theme {
  if (opts.allowUrl) {
    try {
      const q = new URLSearchParams(window.location.search).get("theme");
      if (isTheme(q)) return q;
    } catch { /* ignore */ }
  }
  return readStoredTheme() ?? "dark";
}

const listeners = new Set<() => void>();
const current = (): Theme => (document.documentElement.dataset.theme === "light" ? "light" : "dark");

export function applyTheme(t: Theme, persist = true) {
  document.documentElement.dataset.theme = t;
  if (persist) { try { localStorage.setItem(THEME_KEY, t); } catch { /* ignore */ } }
  listeners.forEach((l) => l());
}

/** Call once at startup. A URL override is applied but not persisted. */
export function initTheme(opts: { allowUrl?: boolean } = {}) {
  applyTheme(resolveTheme(opts), false);
}

export function useTheme(): [Theme, (t: Theme) => void, () => void] {
  const theme = useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    current,
    () => "dark" as Theme,
  );
  return [theme, applyTheme, () => applyTheme(theme === "dark" ? "light" : "dark")];
}
