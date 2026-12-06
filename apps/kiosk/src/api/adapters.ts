import { SEED_STYLES, type CatalogSource, type HairStyle } from "../catalog";
import type { HairstylePreviewProvider, PreviewRequest } from "../provider/types";
import type { ShareService } from "../services";
import { ApiError, CATALOG_KEY, type KioskApi, type KioskSettings } from "./client";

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
  generate({ photo, styleId, colorHex }: PreviewRequest) { return this.api.preview(photo, styleId, colorHex); }
}

export class ApiShare implements ShareService {
  constructor(private api: KioskApi) {}
  async share(preview: Blob) { return { url: (await this.api.share(preview)).url }; }
}

/** Fire-and-forget: a failed log must never block a customer or the wipe. */
export class ApiSessions implements SessionLog {
  constructor(private api: KioskApi) {}
  log(e: Parameters<SessionLog["log"]>[0]) { this.api.session(e).catch((err) => { if (!(err instanceof ApiError)) return; }); }
}

export const demoCatalog: CatalogSource = { load: async () => SEED_STYLES };
