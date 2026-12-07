import { SEED_STYLES, type CatalogSource, type HairStyle } from "../catalog";
import type { HairstylePreviewProvider, PreviewRequest } from "../provider/types";
import type { ShareService } from "../services";
import { ApiError, CATALOG_KEY, type KioskApi, type KioskSettings, type SessionEvent } from "./client";

export interface SessionLog {
  log(e: { startedAt: string; endedAt: string; styleId: string | null; colorHex: string | null; printed: boolean; sentToPhone: boolean }): void;
}
export const noSessionLog: SessionLog = { log: () => {} };

/** Catalog from the API. Caches the last good copy (styles are not customer data) so a dropped network still works. */
export class ApiCatalog implements CatalogSource {
  private last: KioskSettings | null = null;
  constructor(private api: KioskApi) {}
  settings = () => this.last;
  async load(): Promise<HairStyle[]> {
    try {
      const r = await this.api.catalog();
      this.last = r.settings;
      try { localStorage.setItem(CATALOG_KEY, JSON.stringify(r)); } catch { /* storage full: fine */ }
      return r.styles;
    } catch (e) {
      try {
        const c = JSON.parse(localStorage.getItem(CATALOG_KEY) ?? "null");
        if (c?.styles?.length) { this.last = c.settings ?? null; return c.styles; }
      } catch { /* ignore */ }
      throw e;
    }
  }
}

export class HttpProvider implements HairstylePreviewProvider {
  constructor(private api: KioskApi) {}
  generate({ photo, styleId, colorHex, colorName }: PreviewRequest) { return this.api.preview(photo, styleId, colorHex, colorName); }
}

export class ApiShare implements ShareService {
  constructor(private api: KioskApi) {}
  async share(preview: Blob) { return { url: (await this.api.share(preview)).url }; }
}

export const SESSION_QUEUE_KEY = "hairappSessionQueue";
const uuid = () => crypto.randomUUID?.() ?? "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));

/**
 * Fire-and-forget for the customer, but never lost: anonymous events (no photo, no personal data) wait in a small
 * queue while offline and are sent later. Each has an id, so a retry after a lost reply is stored only once.
 */
export class ApiSessions implements SessionLog {
  private flushing = false;
  constructor(private api: KioskApi) {
    void this.flush();
    if (typeof window !== "undefined") window.addEventListener("online", () => void this.flush());
  }
  private read(): SessionEvent[] { try { const q = JSON.parse(localStorage.getItem(SESSION_QUEUE_KEY) ?? "[]"); return Array.isArray(q) ? q : []; } catch { return []; } }
  private write(q: SessionEvent[]) { try { localStorage.setItem(SESSION_QUEUE_KEY, JSON.stringify(q.slice(-200))); } catch { /* storage full: drop */ } }
  log(e: Omit<SessionEvent, "id">) { this.write([...this.read(), { id: uuid(), ...e }]); void this.flush(); }
  async flush() {
    if (this.flushing) return; this.flushing = true;
    try {
      for (const ev of this.read()) {
        try { await this.api.session(ev); }
        catch (err) {
          if (err instanceof ApiError && err.status === 400) { /* will never be accepted: drop it */ }
          else { setTimeout(() => void this.flush(), 60_000); return; } // offline, rate limited or unpaired: keep and retry later
        }
        this.write(this.read().filter((x) => x.id !== ev.id));
      }
    } finally { this.flushing = false; }
  }
}

export const demoCatalog: CatalogSource = { load: async () => SEED_STYLES };
