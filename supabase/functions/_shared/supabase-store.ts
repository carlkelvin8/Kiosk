import type { SupabaseClient } from "@supabase/supabase-js";
import type { Blobs, CatalogStyle, Heartbeat, KioskRow, SessionInput, ShareRow, Store } from "./types.ts";

function must<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

export class SupabaseStore implements Store {
  constructor(private db: SupabaseClient) {}

  async pairByCode(code: string, secretHash: string) {
    const r = await this.db.from("kiosks")
      .update({ secret_hash: secretHash, pairing_code: null, reported_status: "online", last_seen_at: new Date().toISOString(), is_sample: false })
      .eq("pairing_code", code).eq("retired", false)
      .or(`pairing_expires_at.is.null,pairing_expires_at.gt.${new Date().toISOString()}`).select("id, name").maybeSingle();
    return must(r) as { id: string; name: string } | null;
  }
  async enroll(name: string, secretHash: string) {
    return must(await this.db.from("kiosks")
      .insert({ name, secret_hash: secretHash, reported_status: "online", last_seen_at: new Date().toISOString(), is_sample: false })
      .select("id, name").single()) as { id: string; name: string };
  }
  async getKiosk(id: string): Promise<KioskRow | null> {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const d = must(await this.db.from("kiosks").select("id, name, retired, secret_hash").eq("id", id).maybeSingle());
    return d ? { id: d.id, name: d.name, retired: d.retired, secretHash: d.secret_hash } : null;
  }
  async catalog(kioskId: string): Promise<CatalogStyle[]> {
    const [styles, overrides] = await Promise.all([
      this.db.from("hair_styles").select("id, slug, name, category, thumbnail_url, sort_order, hair_length, hair_texture").eq("enabled", true).order("sort_order"),
      this.db.from("kiosk_styles").select("style_id, enabled").eq("kiosk_id", kioskId),
    ]);
    const off = new Set((must(overrides) ?? []).filter((o) => !o.enabled).map((o) => o.style_id));
    return (must(styles) ?? []).filter((s) => !off.has(s.id)).map((s) => ({
      id: s.id, slug: s.slug, name: s.name, category: s.category, thumbnailUrl: s.thumbnail_url, sortOrder: s.sort_order, length: s.hair_length, texture: s.hair_texture,
    }));
  }
  async settings() {
    const rows = must(await this.db.from("settings").select("key, value"));
    return Object.fromEntries((rows ?? []).map((r) => [r.key, r.value]));
  }
  async heartbeat(kioskId: string, hb: Heartbeat, at: Date) {
    must(await this.db.from("kiosks").update({
      last_seen_at: at.toISOString(), version: hb.version, reported_status: hb.status, printer_ok: hb.printerOk, paper_low: hb.paperLow,
    }).eq("id", kioskId));
    must(await this.db.from("heartbeats").insert({ kiosk_id: kioskId, at: at.toISOString(), version: hb.version, status: hb.status, uptime_s: hb.uptimeS }));
  }
  async addSession(kioskId: string, s: SessionInput) {
    const row = { ...(s.id ? { id: s.id } : {}), kiosk_id: kioskId, started_at: s.startedAt, ended_at: s.endedAt, style_id: s.styleId, color_hex: s.colorHex, printed: s.printed, sent_to_phone: s.sentToPhone };
    const first = await this.db.from("session_events").insert(row);
    // A style removed since the kiosk cached its catalog must not lose the (anonymous) session.
    if (first.error?.code === "23503" && s.styleId) must(await this.db.from("session_events").insert({ ...row, style_id: null }));
    else if (first.error?.code === "23505" && s.id) return; // the kiosk retried an event we already stored
    else must(first);
  }
  async styleName(styleId: string) {
    const d = must(await this.db.from("hair_styles").select("name").eq("id", styleId).maybeSingle());
    return d?.name ?? null;
  }
  async addShare(row: ShareRow) {
    must(await this.db.from("shared_results").insert({ kiosk_id: row.kioskId, token: row.token, object_key: row.objectKey, expires_at: row.expiresAt }));
  }
  async takeCommands(kioskId: string, at: Date) {
    // Atomic claim. Delivered-but-unacknowledged commands come back after a minute, so a dropped response loses nothing.
    const stale = new Date(at.getTime() - 60_000).toISOString();
    const d = must(await this.db.from("kiosk_commands").update({ delivered_at: at.toISOString() })
      .eq("kiosk_id", kioskId).is("acked_at", null).or(`delivered_at.is.null,delivered_at.lt.${stale}`).select("id, type, created_at"));
    // PostgREST cannot ORDER a mutation's RETURNING rows (that caused a 500 on the live project), so sort here.
    return (d as Array<{ id: string; type: string; created_at: string }>)
      .sort((x, y) => x.created_at.localeCompare(y.created_at)).map(({ id, type }) => ({ id, type }));
  }
  async ackCommands(kioskId: string, ids: string[], at: Date) {
    if (!ids.length) return;
    must(await this.db.from("kiosk_commands").update({ acked_at: at.toISOString() }).eq("kiosk_id", kioskId).in("id", ids));
  }
  async usePreview(kioskId: string, cap: number) {
    const r = must(await this.db.rpc("use_ai_preview", { p_kiosk: kioskId, p_cap: cap })) as string;
    return r === "ok" || r === "daily_limit" ? r : "monthly_limit"; // anything unexpected pays for nothing
  }
  async refundPreview(kioskId: string) {
    must(await this.db.rpc("refund_ai_preview", { p_kiosk: kioskId }));
  }
  async recordPreview(kioskId: string, outcome: string) {
    must(await this.db.rpc("record_preview_outcome", { p_kiosk: kioskId, p_outcome: outcome }));
  }
  async expiredShareKeys() {
    const d = must(await this.db.from("shared_results").select("object_key").lte("expires_at", new Date().toISOString()));
    return (d ?? []).map((r: { object_key: string }) => r.object_key);
  }
  async forgetShares(keys: string[]) { must(await this.db.from("shared_results").delete().in("object_key", keys)); }
  async purgeOldHeartbeats() {
    must(await this.db.from("heartbeats").delete().lt("at", new Date(Date.now() - 7 * 86_400_000).toISOString()));
    must(await this.db.from("preview_usage").delete().lt("day", new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10)));
  }
}

export class SupabaseBlobs implements Blobs {
  constructor(private db: SupabaseClient, private bucket = "results") {}
  async put(key: string, bytes: Uint8Array, contentType: string) {
    const r = await this.db.storage.from(this.bucket).upload(key, bytes, { contentType, upsert: false });
    if (r.error) throw new Error(r.error.message);
  }
  async signedUrl(key: string, seconds: number) {
    const r = await this.db.storage.from(this.bucket).createSignedUrl(key, seconds);
    if (r.error || !r.data) throw new Error(r.error?.message ?? "sign failed");
    return r.data.signedUrl;
  }
  async remove(keys: string[]) {
    const r = await this.db.storage.from(this.bucket).remove(keys);
    if (r.error) throw new Error(r.error.message);
  }
}

import type { AdminStore } from "./admin.ts";
export class SupabaseAdminStore implements AdminStore {
  constructor(private db: SupabaseClient) {}
  async userFromToken(token: string) {
    const r = await this.db.auth.getUser(token);
    return r.error || !r.data.user ? null : { id: r.data.user.id };
  }
  async roleOf(userId: string) {
    const d = must(await this.db.from("admins").select("role").eq("id", userId).maybeSingle());
    return (d?.role ?? null) as "admin" | "viewer" | "developer" | null;
  }
  async createUser(email: string, password: string) {
    const r = await this.db.auth.admin.createUser({ email, password, email_confirm: true });
    return r.error || !r.data.user ? { error: r.error?.message ?? "failed" } : { id: r.data.user.id };
  }
  async addAdmin(id: string, email: string, role: "admin" | "viewer") { must(await this.db.from("admins").insert({ id, email, role })); }
  async deleteUser(id: string) { const r = await this.db.auth.admin.deleteUser(id); if (r.error) throw new Error(r.error.message); }
  async adminCount() {
    const r = await this.db.from("admins").select("id", { count: "exact", head: true }).eq("role", "admin");
    if (r.error) throw new Error(r.error.message);
    return r.count ?? 0;
  }
}
