// Talks to the Supabase "kiosk" Edge Function. Credentials are the device identity, not customer data.
export interface Identity { id: string; secret: string; name?: string }
export interface KioskSettings { idleTimeoutS: number; photoRetentionMin: number; defaultLanguage: "en" | "fil"; defaultTheme: "dark" | "light" }
export interface ApiStyle { id: string; slug: string; name: string; category: "MEN" | "WOMEN" | "UNISEX"; thumbnailUrl: string | null; sortOrder: number; length?: string | null; texture?: string | null }

export const IDENTITY_KEY = "hairappKiosk";
export const CATALOG_KEY = "hairappCatalog";

export class ApiError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}

export function loadIdentity(): Identity | null {
  try {
    const v = JSON.parse(localStorage.getItem(IDENTITY_KEY) ?? "null");
    return v && typeof v.id === "string" && typeof v.secret === "string" ? v : null;
  } catch { return null; }
}
export const saveIdentity = (i: Identity) => { localStorage.setItem(IDENTITY_KEY, JSON.stringify(i)); keepStorage(); };
/**
 * Asks the browser not to clear this site's storage when the device runs low on space, so the pairing survives.
 * Android Chrome grants it to installed (Home screen) apps and sites used often; it is a no-op where unsupported.
 */
export function keepStorage() {
  try { void navigator.storage?.persist?.().catch(() => false); } catch { /* unsupported */ }
}
export const clearIdentity = () => { try { localStorage.removeItem(IDENTITY_KEY); } catch { /* ignore */ } };

export interface SessionEvent { id?: string; startedAt: string; endedAt: string; styleId: string | null; colorHex: string | null; printed: boolean; sentToPhone: boolean }
export interface Command { id: string; type: string }

export class KioskApi {
  constructor(private base: string, private identity: () => Identity | null = loadIdentity) {}

  private async call(path: string, init: RequestInit = {}, auth = true): Promise<Response> {
    const headers = new Headers(init.headers);
    if (auth) {
      const id = this.identity();
      if (!id) throw new ApiError(401, "not_paired");
      headers.set("x-kiosk-id", id.id); headers.set("x-kiosk-secret", id.secret);
    }
    let res: Response;
    try { res = await fetch(`${this.base}${path}`, { ...init, headers, signal: init.signal ?? AbortSignal.timeout(30_000) }); }
    catch { throw new ApiError(0, "network"); }
    if (!res.ok) throw new ApiError(res.status, ((await res.json().catch(() => ({}))) as { error?: string }).error ?? "error");
    return res;
  }
  private post(path: string, json: unknown) {
    return this.call(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(json) });
  }

  async pair(code: string): Promise<Identity> {
    const r = await this.call("/pair", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) }, false);
    const b = (await r.json()) as { kioskId: string; secret: string; name: string };
    return { id: b.kioskId, secret: b.secret, name: b.name };
  }
  /** Open enrollment: registers this device with no code. 403 when the server has it turned off. */
  async enroll(): Promise<Identity> {
    const r = await this.call("/enroll", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }, false);
    const b = (await r.json()) as { kioskId: string; secret: string; name: string };
    return { id: b.kioskId, secret: b.secret, name: b.name };
  }
  async catalog(): Promise<{ styles: ApiStyle[]; settings: KioskSettings }> { return (await this.call("/catalog")).json(); }
  /** One request per tick: reports health, acknowledges earlier commands and returns new ones. */
  async heartbeat(hb: { version: string; status: "online" | "updating"; uptime: number; printerOk?: boolean; paperLow?: boolean; ack?: string[] }): Promise<Command[]> {
    const r = (await (await this.post("/heartbeat", hb)).json().catch(() => ({}))) as { commands?: Command[] };
    return Array.isArray(r.commands) ? r.commands : [];
  }
  async session(ev: SessionEvent) { await this.post("/sessions", ev); }
  async commands(): Promise<Array<{ id: string; type: string }>> { return ((await (await this.call("/commands")).json()) as { commands: Array<{ id: string; type: string }> }).commands; }
  async share(preview: Blob): Promise<{ url: string; expiresAt: string }> {
    const f = new FormData(); f.set("preview", preview, "preview.jpg");
    return (await this.call("/share", { method: "POST", body: f })).json();
  }
  async preview(photo: Blob, styleId: string, colorHex: string, colorName?: string): Promise<Blob> {
    const f = new FormData(); f.set("photo", photo, "photo.jpg"); f.set("styleId", styleId); f.set("colorHex", colorHex);
    if (colorName) f.set("colorName", colorName.slice(0, 120));
    return (await this.call("/preview", { method: "POST", body: f })).blob();
  }
}
