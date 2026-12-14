import type { Blobs, CatalogStyle, Ctx, Heartbeat, KioskRow, SessionInput, ShareRow, Store } from "../functions/_shared/types.ts";

export class MemoryStore implements Store {
  kiosks = new Map<string, KioskRow & { pairingCode: string | null; pairingExpires?: Date; lastSeen?: Date; version?: string; paperLow?: boolean; printerOk?: boolean }>();
  styles: Array<CatalogStyle & { enabled: boolean }> = [];
  overrides: Array<{ kioskId: string; styleId: string; enabled: boolean }> = [];
  config: Record<string, string> = { photo_retention_min: "15", idle_timeout_s: "60" };
  sessions: Array<SessionInput & { kioskId: string }> = [];
  shares: Array<ShareRow> = [];
  heartbeats: Array<Heartbeat & { kioskId: string; at: Date }> = [];
  commands: Array<{ id: string; kioskId: string; type: string; delivered?: Date; acked?: boolean }> = [];
  usage = new Map<string, number>();

  async pairByCode(code: string, secretHash: string) {
    const k = [...this.kiosks.values()].find((x) => x.pairingCode === code && !x.retired && (!x.pairingExpires || x.pairingExpires > this.now));
    if (!k) return null;
    k.pairingCode = null; k.secretHash = secretHash;
    return { id: k.id, name: k.name };
  }
  async enroll(name: string, secretHash: string) {
    const id = crypto.randomUUID();
    this.kiosks.set(id, { id, name, retired: false, secretHash, pairingCode: null });
    return { id, name };
  }
  async getKiosk(id: string) { return this.kiosks.get(id) ?? null; }
  async catalog(kioskId: string) {
    return this.styles.filter((s) => s.enabled && !this.overrides.some((o) => o.kioskId === kioskId && o.styleId === s.id && !o.enabled));
  }
  async settings() { return this.config; }
  async heartbeat(kioskId: string, hb: Heartbeat, at: Date) {
    const k = this.kiosks.get(kioskId)!; k.lastSeen = at; k.version = hb.version; k.paperLow = hb.paperLow; k.printerOk = hb.printerOk;
    this.heartbeats.push({ ...hb, kioskId, at });
  }
  async addSession(kioskId: string, s: SessionInput) { if (s.id && this.sessions.some((x) => x.id === s.id)) return; this.sessions.push({ ...s, kioskId }); }
  async styleName(id: string) { return this.styles.find((s) => s.id === id)?.name ?? null; }
  async addShare(r: ShareRow) { this.shares.push(r); }
  async takeCommands(kioskId: string, at: Date) {
    const out = this.commands.filter((c) => c.kioskId === kioskId && !c.acked && (!c.delivered || at.getTime() - c.delivered.getTime() > 60_000));
    out.forEach((c) => (c.delivered = at));
    return out.map(({ id, type }) => ({ id, type }));
  }
  async ackCommands(kioskId: string, ids: string[]) { this.commands.filter((c) => c.kioskId === kioskId && ids.includes(c.id)).forEach((c) => (c.acked = true)); }
  outcomes: Array<[string, string]> = [];
  async recordPreview(kioskId: string, outcome: string) { this.outcomes.push([kioskId, outcome]); }
  /** Monthly images left for the branch; a counted preview uses one, a refund gives it back. */
  left = Infinity;
  usedFor: string[] = [];
  refunds: string[] = [];
  async usePreview(kioskId: string, cap: number) {
    this.usedFor.push(kioskId);
    if (this.left <= 0) return "monthly_limit" as const;
    const n = this.usage.get(kioskId) ?? 0;
    if (n >= cap) return "daily_limit" as const;
    this.usage.set(kioskId, n + 1); this.left -= 1; return "ok" as const;
  }
  async refundPreview(kioskId: string) { this.refunds.push(kioskId); this.left += 1; }
  async expiredShareKeys() { const now = this.now.getTime(); return this.shares.filter((s) => Date.parse(s.expiresAt) <= now).map((s) => s.objectKey); }
  async forgetShares(keys: string[]) { this.shares = this.shares.filter((s) => !keys.includes(s.objectKey)); }
  async purgeOldHeartbeats() {}
  now = new Date("2026-12-07T10:00:00Z");
}

export class MemoryBlobs implements Blobs {
  files = new Map<string, { bytes: Uint8Array; contentType: string }>();
  async put(key: string, bytes: Uint8Array, contentType: string) { this.files.set(key, { bytes, contentType }); }
  async signedUrl(key: string, seconds: number) { return `https://files.test/${key}?exp=${seconds}`; }
  async remove(keys: string[]) { keys.forEach((k) => this.files.delete(k)); }
}

export const K1 = "11111111-1111-4111-8111-111111111111";
export const STYLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const STYLE2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
export const ORIGIN = "https://kiosk.example.com";

export function setup(env: Partial<Ctx["env"]> = {}) {
  const store = new MemoryStore(); const blobs = new MemoryBlobs();
  store.kiosks.set(K1, { id: K1, name: "Kiosk 01", retired: false, secretHash: null, pairingCode: "ABCD2345" });
  store.styles.push(
    { id: STYLE, slug: "textured-crop", name: "Textured crop", category: "MEN", thumbnailUrl: null, sortOrder: 0, enabled: true },
    { id: STYLE2, slug: "pixie-cut", name: "Pixie cut", category: "WOMEN", thumbnailUrl: null, sortOrder: 1, enabled: true },
  );
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const ctx: Ctx = {
    store, blobs, now: () => store.now,
    fetch: (async (url: string, init?: RequestInit) => { calls.push({ url, init }); return new Response(new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), { headers: { "content-type": "image/jpeg" } }); }) as typeof fetch,
    env: { allowedOrigins: [ORIGIN], ...env },
  };
  return { store, blobs, ctx, calls };
}

export const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0]);
export const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72]);

export function req(method: string, path: string, opts: { json?: unknown; form?: FormData; headers?: Record<string, string> } = {}) {
  const headers: Record<string, string> = { origin: ORIGIN, ...opts.headers };
  let body: BodyInit | undefined;
  if (opts.json !== undefined) { body = JSON.stringify(opts.json); headers["content-type"] = "application/json"; }
  if (opts.form) body = opts.form;
  return new Request(`https://x.supabase.co/functions/v1/kiosk${path}`, { method, headers, body });
}
export const form = (fields: Record<string, string | Blob>) => { const f = new FormData(); for (const [k, v] of Object.entries(fields)) f.set(k, v); return f; };
