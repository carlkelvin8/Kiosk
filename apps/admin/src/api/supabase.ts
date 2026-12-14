import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deriveStatus, validateSettings, type AdminApi, type AdminUser, type Alert, type CommandType, type DayCount, type FleetKiosk, type HeartbeatRow, type KioskDetail, type Overview, type Popular, type Profile, type Role, type SessionRow, type Settings, type Style, type StyleInput, type UsageDay, type BranchCredit, type ReloadRequest, type ReloadPayment, validateReloadImages, validateReloadPayment, type Range, type PreviewStat, type ActivityRow } from "./types";

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
function ok<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(friendly(r.error.message));
  return r.data;
}
function friendly(m: string) {
  if (/forbidden|row-level security|permission denied/i.test(m)) return "You don't have permission to do that.";
  if (/duplicate key/i.test(m)) return "That already exists.";
  if (/Failed to fetch|NetworkError/i.test(m)) return "Can't reach the server. Check your connection.";
  return m;
}
const KIOSK_COLS = "id, name, site, version, reported_status, printer_ok, paper_low, retired, is_sample, last_seen_at, created_at";
const detail = (r: Row): KioskDetail => ({
  id: r.id, name: r.name, site: r.site, pairingCode: (r.pairing_code ?? null) as string | null, version: r.version, printerOk: r.printer_ok, paperLow: r.paper_low, retired: r.retired,
  isSample: r.is_sample, lastSeenAt: r.last_seen_at, createdAt: r.created_at,
  status: deriveStatus({ lastSeenAt: r.last_seen_at, reportedStatus: r.reported_status, retired: r.retired }, new Date()),
});
const style = (r: Row): Style => ({ id: r.id, slug: r.slug, name: r.name, category: r.category, thumbnailUrl: r.thumbnail_url, enabled: r.enabled, sortOrder: r.sort_order, length: r.hair_length ?? null, texture: r.hair_texture ?? null });
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "style";

export class SupabaseAdminApi implements AdminApi {
  readonly demo = false;
  private db: SupabaseClient;
  constructor(url: string, anonKey: string) { this.db = createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } }); }

  private async profile(): Promise<Profile | null> {
    const { data } = await this.db.auth.getSession();
    const u = data.session?.user; if (!u) return null;
    const row = ok(await this.db.from("admins").select("id, email, role").eq("id", u.id).maybeSingle());
    return row ? { id: row.id, email: row.email, role: row.role } : null;
  }
  async signIn(email: string, password: string) {
    const r = await this.db.auth.signInWithPassword({ email: email.trim(), password });
    if (r.error) throw new Error(/network|fetch/i.test(r.error.message) ? friendly(r.error.message) : "Wrong email or password.");
    const p = await this.profile();
    if (!p) { await this.db.auth.signOut(); throw new Error("This account doesn't have dashboard access."); }
    return p;
  }
  async signOut() { await this.db.auth.signOut(); }
  session() { return this.profile(); }

  async overview(): Promise<Overview> {
    const r = ok(await this.db.rpc("overview_stats")) as Row;
    return { kiosksTotal: r.kiosks_total, kiosksOnline: r.kiosks_online, needsAttention: r.needs_attention, sessionsToday: r.sessions_today, printsToday: r.prints_today, avgSessionS: r.avg_session_s, isSample: r.is_sample };
  }
  async fleet(includeRetired = false): Promise<FleetKiosk[]> {
    return (ok(await this.db.rpc("fleet")) as Row[]).filter((r) => includeRetired || !r.retired).map((r) => ({
      id: r.id, name: r.name, site: r.site, status: r.status, lastSeenAt: r.last_seen_at, version: r.version, printerOk: r.printer_ok, paperLow: r.paper_low, retired: r.retired }));
  }
  async sessionsByDay(days: number): Promise<DayCount[]> { return (ok(await this.db.rpc("sessions_by_day", { days })) as Row[]).map((r) => ({ day: r.day, sessions: Number(r.sessions) })); }
  async popular(n: number): Promise<Popular[]> { return (ok(await this.db.rpc("popular_styles", { n })) as Row[]).map((r) => ({ styleId: r.style_id, name: r.name, uses: Number(r.uses) })); }
  async alerts(): Promise<Alert[]> { return (ok(await this.db.rpc("alerts")) as Row[]).map((r) => ({ kind: r.kind, kioskId: r.kiosk_id, kioskName: r.kiosk_name, message: r.message })); }
  async pushUpdate(version: string) { return ok(await this.db.rpc("push_release", { new_version: version.trim() })) as number; }
  async clearSample() { return ok(await this.db.rpc("clear_sample_data")) as number; }

  async addKiosk(name: string, site: string) {
    const row = ok(await this.db.from("kiosks").insert({ name: name.trim(), site: site.trim() }).select(KIOSK_COLS).single()) as Row;
    return detail({ ...row, pairing_code: await this.code(row.id) });
  }
  /** Pairing codes are readable by admins only (via RPC); viewers just see none. */
  private async code(id: string): Promise<string | null> {
    const { data, error } = await this.db.rpc("kiosk_pairing_code", { target: id });
    return error ? null : (data as string | null);
  }
  async kiosk(id: string) {
    const row = ok(await this.db.from("kiosks").select(KIOSK_COLS).eq("id", id).single()) as Row;
    return detail({ ...row, pairing_code: await this.code(id) });
  }
  async updateKiosk(id: string, p: { name: string; site: string }) { ok(await this.db.from("kiosks").update({ name: p.name.trim(), site: p.site.trim() }).eq("id", id)); }
  async setRetired(id: string, retired: boolean) { ok(await this.db.from("kiosks").update({ retired }).eq("id", id)); }
  async deleteKiosk(id: string) { ok(await this.db.from("kiosks").delete().eq("id", id)); }
  async resetPairing(id: string) { return ok(await this.db.rpc("reset_pairing", { target: id })) as string; }
  async sendCommand(id: string, type: CommandType) { ok(await this.db.from("kiosk_commands").insert({ kiosk_id: id, type })); }
  async heartbeats(id: string, limit: number): Promise<HeartbeatRow[]> {
    return (ok(await this.db.from("heartbeats").select("at, version, status, uptime_s").eq("kiosk_id", id).order("at", { ascending: false }).limit(limit)) as Row[])
      .map((r) => ({ at: r.at, version: r.version, status: r.status, uptimeS: r.uptime_s }));
  }

  async styles() { return (ok(await this.db.from("hair_styles").select("*").order("category").order("sort_order")) as Row[]).map(style); }
  async saveStyle(i: StyleInput) {
    const patch: Row = { name: i.name.trim(), category: i.category, enabled: i.enabled, hair_length: i.length ?? null, hair_texture: i.texture ?? null };
    if (i.thumbnailUrl !== undefined) patch.thumbnail_url = i.thumbnailUrl;
    if (i.id) return style(ok(await this.db.from("hair_styles").update(patch).eq("id", i.id).select("*").single()) as Row);
    const taken = new Set((ok(await this.db.from("hair_styles").select("slug")) as Row[]).map((r) => r.slug));
    let s = slug(i.name), n = 2; const base = s; while (taken.has(s)) s = `${base}-${n++}`;
    return style(ok(await this.db.from("hair_styles").insert({ ...patch, slug: s, sort_order: 100 }).select("*").single()) as Row);
  }
  async deleteStyle(id: string) { ok(await this.db.from("hair_styles").delete().eq("id", id)); }
  async uploadThumbnail(file: File) {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("Use a PNG, JPEG or WebP image.");
    if (file.size > 1024 * 1024) throw new Error("Image must be 1 MB or smaller.");
    const path = `${crypto.randomUUID()}.${file.type.split("/")[1].replace("jpeg", "jpg")}`;
    const r = await this.db.storage.from("thumbnails").upload(path, file, { contentType: file.type });
    if (r.error) throw new Error(friendly(r.error.message));
    return this.db.storage.from("thumbnails").getPublicUrl(path).data.publicUrl;
  }
  async disabledKiosks(styleId: string) { return (ok(await this.db.from("kiosk_styles").select("kiosk_id").eq("style_id", styleId).eq("enabled", false)) as Row[]).map((r) => r.kiosk_id); }
  async setKioskStyle(styleId: string, kioskId: string, enabled: boolean) {
    if (enabled) ok(await this.db.from("kiosk_styles").delete().eq("style_id", styleId).eq("kiosk_id", kioskId));
    else ok(await this.db.from("kiosk_styles").upsert({ style_id: styleId, kiosk_id: kioskId, enabled: false }));
  }

  async sessions(page: number, pageSize: number, range: Range = {}) {
    let q = this.db.from("session_events").select("id, started_at, ended_at, color_hex, printed, sent_to_phone, kiosks(name), hair_styles(name)", { count: "exact" });
    if (range.from) q = q.gte("started_at", new Date(`${range.from}T00:00:00+08:00`).toISOString());
    if (range.to) q = q.lte("started_at", new Date(`${range.to}T23:59:59.999+08:00`).toISOString());
    const r = await q.order("started_at", { ascending: false }).range(page * pageSize, page * pageSize + pageSize - 1);
    const rows: SessionRow[] = (ok(r) as Row[]).map((e) => ({
      id: e.id, kioskName: e.kiosks?.name ?? "?", startedAt: e.started_at, durationS: e.ended_at ? Math.round((Date.parse(e.ended_at) - Date.parse(e.started_at)) / 1000) : null,
      styleName: e.hair_styles?.name ?? null, colorHex: e.color_hex, printed: e.printed, sentToPhone: e.sent_to_phone }));
    return { rows, total: r.count ?? 0 };
  }
  async allSessions(range: Range = {}) {
    const all: SessionRow[] = [];
    for (let page = 0; page < 20; page++) { // the API returns at most 1000 rows a call; 20,000 is the ceiling
      const { rows, total } = await this.sessions(page, 1000, range);
      all.push(...rows);
      if (!rows.length || all.length >= total) break;
    }
    return all;
  }
  async previewStats(from?: string): Promise<PreviewStat[]> {
    let q = this.db.from("preview_outcomes").select("day, kiosk_id, outcome, n");
    if (from) q = q.gte("day", from);
    const rows = ok(await q.order("day", { ascending: false }).limit(1000)) as Row[];
    const names = new Map((await this.fleet(true)).map((k) => [k.id, k.name]));
    return rows.map((r) => ({ day: r.day, kioskId: r.kiosk_id, kioskName: names.get(r.kiosk_id) ?? "Deleted kiosk", outcome: r.outcome, n: r.n }));
  }
  async activity(): Promise<ActivityRow[]> {
    return (ok(await this.db.from("activity_log").select("id, at, actor, action, target, label").order("id", { ascending: false }).limit(500)) as Row[])
      .map((r) => ({ id: r.id, at: r.at, actor: r.actor, action: r.action, target: r.target, label: r.label }));
  }
  async changePassword(next: string) {
    if (next.length < 12) throw new Error("Password must be at least 12 characters.");
    const { error } = await this.db.auth.updateUser({ password: next });
    if (error) throw new Error(error.message);
  }

  async usage(): Promise<UsageDay[]> {
    const days = ok(await this.db.from("ai_usage_daily").select("day, n").order("day", { ascending: false }).limit(1000)) as Row[];
    return days.map((d) => ({ day: d.day, images: d.n }));
  }

  async credits(): Promise<BranchCredit[]> {
    return ((ok(await this.db.rpc("ai_branch_status")) as Row[]) ?? []).map((r) => ({
      branch: r.branch, kiosks: Number(r.kiosks ?? 0), used: Number(r.used ?? 0), monthlyLimit: Number(r.monthly_limit ?? 100),
      reloaded: Number(r.reloaded ?? 0), allowance: Number(r.allowance ?? 100),
      request: r.request_id ? { id: r.request_id, images: Number(r.request_images), by: r.requested_by ?? "", at: r.requested_at } : null,
    }));
  }
  async requestReload(branch: string, images: number, pay: ReloadPayment) {
    const e = validateReloadImages(images) ?? validateReloadPayment(pay); if (e) throw new Error(e);
    const r = await this.db.from("reload_requests").insert({ branch, images, pay_reference: pay.reference.replace(/\s/g, ""), pay_amount: pay.amount,
      bill_name: pay.billName.trim(), bill_tin: pay.billTin.trim(), bill_address: pay.billAddress.trim(), bill_email: pay.billEmail.trim() });
    if (r.error) throw new Error(
      r.error.code === "23505" && /one_ref/.test(r.error.message) ? "This GCash reference number was already used for another reload." :
      r.error.code === "23505" ? "This branch already has a reload request waiting." :
      r.error.code === "23514" ? "Check the payment details: reference number, amount, name, address and email." :
      "Could not send the request.");
  }
  async reloadRequests(): Promise<ReloadRequest[]> {
    return (ok(await this.db.from("reload_requests").select("*").order("created_at", { ascending: false }).limit(200)) as Row[]).map((r) => ({
      id: r.id, branch: r.branch, images: r.images, by: r.requested_by, at: r.created_at, status: r.status, decidedBy: r.decided_by, decidedAt: r.decided_at,
      pay: r.pay_reference ? { reference: r.pay_reference, amount: Number(r.pay_amount ?? 0), billName: r.bill_name ?? "", billTin: r.bill_tin ?? "", billAddress: r.bill_address ?? "", billEmail: r.bill_email ?? "" } : null,
    }));
  }
  async decideReload(id: string, approve: boolean) { ok(await this.db.rpc("decide_reload", { p_id: id, p_approve: approve })); }
  async addReload(branch: string, images: number) {
    const e = validateReloadImages(images); if (e) throw new Error(e);
    ok(await this.db.from("ai_reloads").insert({ branch, images }));
  }
  async settings(): Promise<Settings> {
    const m = Object.fromEntries((ok(await this.db.from("settings").select("key, value")) as Row[]).map((r) => [r.key, r.value]));
    return { idleTimeoutS: Number(m.idle_timeout_s ?? 60), photoRetentionMin: Number(m.photo_retention_min ?? 15), previewDailyCap: Number(m.preview_daily_cap ?? 300), aiMonthlyLimit: /^\d{1,7}$/.test(m.ai_monthly_limit ?? "") ? Number(m.ai_monthly_limit) : 100, defaultLanguage: m.default_language === "fil" ? "fil" : "en", defaultTheme: m.default_theme === "light" ? "light" : "dark" };
  }
  async saveSettings(s: Settings) {
    const e = validateSettings(s); if (e) throw new Error(e);
    ok(await this.db.from("settings").upsert([
      { key: "idle_timeout_s", value: String(s.idleTimeoutS) }, { key: "photo_retention_min", value: String(s.photoRetentionMin) }, { key: "preview_daily_cap", value: String(s.previewDailyCap) }, { key: "ai_monthly_limit", value: String(s.aiMonthlyLimit) },
      { key: "default_language", value: s.defaultLanguage }, { key: "default_theme", value: s.defaultTheme },
    ]));
  }
  async admins(): Promise<AdminUser[]> { return (ok(await this.db.from("admins").select("id, email, role").order("email")) as Row[]).map((r) => ({ id: r.id, email: r.email, role: r.role })); }
  private async adminFn(body: object) {
    const r = await this.db.functions.invoke("admin", { body });
    if (r.error) {
      let code = ""; try { code = (await (r.error as { context?: Response }).context?.json())?.error ?? ""; } catch { /* ignore */ }
      throw new Error(({ user_exists: "That email already has an account.", invalid_input: "Check the email, role and a password of at least 12 characters.", forbidden: "Only admins can do that.", cannot_delete_self: "You can't remove yourself." } as Record<string, string>)[code] ?? "Could not complete that.");
    }
  }
  createAdmin(email: string, password: string, role: Role) { return this.adminFn({ action: "create", email, password, role }); }
  async setAdminRole(id: string, role: Role) {
    const rows = ok(await this.db.from("admins").update({ role }).eq("id", id).select("id")) as Row[] | null;
    if (!rows?.length) throw new Error("Only the developer can do that."); // the row is hidden from this user (a developer account)
  }
  deleteAdmin(id: string) { return this.adminFn({ action: "delete", id }); }
}
