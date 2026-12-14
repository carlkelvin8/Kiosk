import { cloneElement, createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from "react";
import type { FleetStatus } from "../api/types";

export const STATUS_LABEL: Record<FleetStatus, string> = { online: "Online", updating: "Updating", offline: "Offline", retired: "Retired" };

/** Colour dot AND a text label, so status never depends on colour alone. */
export function StatusBadge({ status }: { status: FleetStatus }) {
  return <span className="status"><span className="dot" data-status={status} aria-hidden="true" />{STATUS_LABEL[status]}</span>;
}

export function relTime(iso: string | null, now = new Date()): string {
  if (!iso) return "Never";
  const s = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / 1000));
  if (s < 5) return "Just now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
export function fmtDuration(s: number): string {
  if (!s) return "0s";
  const m = Math.floor(s / 60); return m ? `${m}m ${String(s % 60).padStart(2, "0")}s` : `${s}s`;
}

export function Icon({ d, children }: { d?: string; children?: ReactNode }) {
  return <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">{d ? <path d={d} /> : children}</svg>;
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // The latest onClose, without re-running the focus effect: callers often pass a new function on every render,
  // and re-running would pull focus back to the first field while someone types in another.
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("input, select, button, textarea")?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close.current(); };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); prev?.focus(); };
  }, []);
  return (
    <div className="scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) close.current(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <h2>{title}</h2>{children}
      </div>
    </div>
  );
}

/** The label is the control's accessible name; the hint is its description (not part of the name). */
export function Field({ label, children, hint, unit, extra }: { label: string; children: ReactElement<{ id?: string; "aria-describedby"?: string }>; hint?: string; unit?: string; extra?: ReactNode }) {
  const id = useId(); const hintId = `${id}-hint`;
  const control = cloneElement(children, { id, ...(hint ? { "aria-describedby": hintId } : {}) });
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {unit ? <div className="unitwrap">{control}<span className="unit" aria-hidden="true">{unit}</span></div> : control}
      {extra}
      {hint && <small id={hintId}>{hint}</small>}
    </div>
  );
}

interface Toast { id: number; text: string; kind: "ok" | "err" }
const ToastCtx = createContext<(text: string, kind?: "ok" | "err") => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const push = useCallback((text: string, kind: "ok" | "err" = "ok") => {
    const id = Date.now() + Math.random();
    setList((l) => [...l, { id, text, kind }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), kind === "err" ? 6000 : 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">{list.map((t) => <div key={t.id} className="toast" data-kind={t.kind}>{t.text}</div>)}</div>
    </ToastCtx.Provider>
  );
}

/** Runs an async action, shows a success or error toast, never leaves the button stuck. */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async <T,>(fn: () => Promise<T>, success?: string): Promise<T | undefined> => {
    setBusy(true);
    try { const r = await fn(); if (success) toast(success); return r; }
    catch (e) { toast((e as Error).message || "Something went wrong.", "err"); return undefined; }
    finally { setBusy(false); }
  }, [toast]);
  return { run, busy };
}

export function Empty({ children }: { children: ReactNode }) { return <p className="empty">{children}</p>; }
export function ErrorNote({ message, retry }: { message: string; retry?: () => void }) {
  return message ? <p className="errnote" role="alert">{message}{retry && <button type="button" className="linkbtn" onClick={retry}>Retry</button>}</p> : null;
}
