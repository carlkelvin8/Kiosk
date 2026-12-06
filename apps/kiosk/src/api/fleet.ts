import { useEffect, useRef } from "react";
import type { KioskApi } from "./client";

export const HEARTBEAT_MS = 30_000;
declare const __APP_VERSION__: string;
export const APP_VERSION = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "dev";

export interface FleetHandlers { reload(): void; onUpdate(): void }

/** One heartbeat + command poll. Pure enough to test. Errors are swallowed: the kiosk keeps working offline. */
export async function fleetTick(api: KioskApi, startedAt: number, h: FleetHandlers, now = Date.now()) {
  try {
    await api.heartbeat({ version: APP_VERSION, status: "online", uptime: Math.max(0, Math.round((now - startedAt) / 1000)), printerOk: true, paperLow: false });
    for (const c of await api.commands()) {
      if (c.type === "restart" || c.type === "reload") h.reload();
      else if (c.type === "update") h.onUpdate();
    }
  } catch { /* offline or revoked: try again next tick */ }
}

/** Heartbeat every 30s. Reload commands only apply on the Welcome screen so nobody loses a session. */
export function useFleet(api: KioskApi | null, onWelcome: boolean) {
  const welcome = useRef(onWelcome); welcome.current = onWelcome;
  const pending = useRef(false);
  const started = useRef(Date.now());
  useEffect(() => {
    if (!api) return;
    const run = () => fleetTick(api, started.current, {
      reload: () => { pending.current = true; },
      onUpdate: () => { pending.current = true; },
    }).then(() => { if (pending.current && welcome.current) location.reload(); });
    void run();
    const id = setInterval(run, HEARTBEAT_MS);
    return () => clearInterval(id);
  }, [api]);
  useEffect(() => { if (onWelcome && pending.current) location.reload(); }, [onWelcome]);
}
