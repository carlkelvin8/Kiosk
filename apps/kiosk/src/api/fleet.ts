import { useEffect, useRef } from "react";
import { ApiError, type KioskApi } from "./client";

export const HEARTBEAT_MS = 60_000;
declare const __APP_VERSION__: string;
export const APP_VERSION = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "dev";

const ACK_KEY = "hairappAck";
const HW_KEY = "hairappHw";
export interface Hardware { printerOk: boolean; paperLow: boolean }
/** Browsers cannot see the printer, so staff report it from the staff panel and it rides on every heartbeat. */
export function loadHardware(): Hardware {
  try { const v = JSON.parse(localStorage.getItem(HW_KEY) ?? "{}"); return { printerOk: v.printerOk !== false, paperLow: v.paperLow === true }; } catch { return { printerOk: true, paperLow: false }; }
}
export const saveHardware = (h: Hardware) => { try { localStorage.setItem(HW_KEY, JSON.stringify(h)); } catch { /* ignore */ } };
const loadAcks = (): string[] => { try { const v = JSON.parse(localStorage.getItem(ACK_KEY) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 20) : []; } catch { return []; } };
const saveAcks = (ids: string[]) => { try { localStorage.setItem(ACK_KEY, JSON.stringify(ids)); } catch { /* ignore */ } };

export interface FleetHandlers { reload(): void; onUpdate(): void; onUnauthorized?(): void; onAuthorized?(): void }

/**
 * One heartbeat. Commands come back in the reply and are acknowledged on the NEXT beat; the ids are kept in storage
 * so a reload in between cannot make the server repeat them forever. Errors are swallowed: the kiosk works offline.
 */
export async function fleetTick(api: KioskApi, startedAt: number, h: FleetHandlers, now = Date.now()) {
  try {
    const ack = loadAcks();
    const cmds = await api.heartbeat({ version: APP_VERSION, status: "online", uptime: Math.max(0, Math.round((now - startedAt) / 1000)), ...loadHardware(), ack });
    saveAcks(cmds.map((c) => c.id));
    h.onAuthorized?.();
    for (const c of cmds) {
      if (c.type === "restart" || c.type === "reload") h.reload();
      else if (c.type === "update") h.onUpdate();
    }
  } catch (e) { if (e instanceof ApiError && e.status === 401) h.onUnauthorized?.(); /* otherwise offline: try again next tick */ }
}

/** Heartbeat every 60s. Reload commands only apply on the Welcome screen so nobody loses a session. */
export function useFleet(api: KioskApi | null, onWelcome: boolean, onAuth?: (ok: boolean) => void) {
  const welcome = useRef(onWelcome); welcome.current = onWelcome;
  const authCb = useRef(onAuth); authCb.current = onAuth;
  const pending = useRef(false);
  const started = useRef(Date.now());
  useEffect(() => {
    if (!api) return;
    const run = () => fleetTick(api, started.current, {
      reload: () => { pending.current = true; },
      onUpdate: () => { pending.current = true; },
      onUnauthorized: () => authCb.current?.(false), onAuthorized: () => authCb.current?.(true),
    }).then(() => { if (pending.current && welcome.current) location.reload(); });
    void run();
    const id = setInterval(run, HEARTBEAT_MS);
    return () => clearInterval(id);
  }, [api]);
  useEffect(() => { if (onWelcome && pending.current) location.reload(); }, [onWelcome]);
}
