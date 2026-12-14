import { deriveStatus, needsAttention, validateSettings, type AdminApi, type AdminUser, type Alert, type CommandType, type FleetKiosk, type HeartbeatRow, type KioskDetail, type Profile, type Role, type SessionRow, type Settings, type Style, type StyleInput, type UsageDay, type BranchCredit, type ReloadRequest, type ReloadPayment, validateReloadImages, validateReloadPayment, type Range, type PreviewStat, type ActivityRow } from "./types";
import { dayOf } from "./insights";

const NAMES: Array<[string, import("./types").Category]> = [
  ["Textured crop", "MEN"], ["Side part", "MEN"], ["Taper fade", "MEN"], ["Pompadour", "MEN"], ["Buzz cut", "MEN"], ["Undercut", "MEN"],
  ["Crew cut", "MEN"], ["French crop", "MEN"], ["Quiff", "MEN"], ["Faux hawk", "MEN"], ["Comb over", "MEN"], ["Two block", "MEN"], ["Middle part", "MEN"], ["Curly fringe", "MEN"], ["Man bun", "MEN"], ["Mid fade", "MEN"], ["Caesar cut", "MEN"], ["High and tight", "MEN"], ["Spiky hair", "MEN"], ["Long flow", "MEN"], ["Dreadlocks", "MEN"],
  ["Layered bob", "WOMEN"], ["Curtain bangs", "WOMEN"], ["Long layers", "WOMEN"], ["Pixie cut", "WOMEN"], ["Shag", "WOMEN"], ["Wolf cut", "WOMEN"],
  ["Butterfly cut", "WOMEN"], ["Long bob", "WOMEN"], ["Beach waves", "WOMEN"], ["Hime cut", "WOMEN"], ["Blunt bob", "WOMEN"], ["Wispy bangs", "WOMEN"], ["Face-framing layers", "WOMEN"], ["C-curl", "WOMEN"], ["Curly shag", "WOMEN"], ["French bob", "WOMEN"], ["Box braids", "WOMEN"], ["High ponytail", "WOMEN"], ["Messy bun", "WOMEN"], ["Long curls", "WOMEN"], ["Sleek straight", "WOMEN"],
  ["Low fade", "MEN"], ["High fade", "MEN"], ["Skin fade", "MEN"], ["Drop fade", "MEN"], ["Burst fade", "MEN"], ["Temple fade", "MEN"], ["Ivy League", "MEN"], ["Flat top", "MEN"], ["Butch cut", "MEN"], ["Induction cut", "MEN"], ["Shaved head", "MEN"], ["Hard part", "MEN"], ["Side swept fringe", "MEN"], ["Textured fringe", "MEN"], ["Messy fringe", "MEN"], ["Brush up", "MEN"], ["Slick back undercut", "MEN"], ["Disconnected undercut", "MEN"], ["Modern mullet", "MEN"], ["Fade mullet", "MEN"], ["Mohawk", "MEN"], ["Burst fade mohawk", "MEN"], ["Edgar cut", "MEN"], ["Curtain hair", "MEN"], ["Korean comma hair", "MEN"], ["Korean perm", "MEN"], ["Down perm fringe", "MEN"], ["Wavy fringe", "MEN"], ["Wavy side part", "MEN"], ["Curly fade", "MEN"], ["Curly undercut", "MEN"], ["Afro", "MEN"], ["Short afro", "MEN"], ["Afro taper", "MEN"], ["Twists", "MEN"], ["Cornrows", "MEN"], ["360 waves", "MEN"], ["Sponge coils", "MEN"], ["Short dreads", "MEN"], ["Top knot", "MEN"], ["Man ponytail", "MEN"], ["Half-up bun", "MEN"], ["Long straight", "MEN"], ["Long wavy", "MEN"], ["Shoulder length", "MEN"], ["Surfer hair", "MEN"], ["Gentleman's cut", "MEN"], ["Executive contour", "MEN"],
  ["Short bob", "WOMEN"], ["A-line bob", "WOMEN"], ["Inverted bob", "WOMEN"], ["Asymmetrical bob", "WOMEN"], ["Wavy bob", "WOMEN"], ["Curly bob", "WOMEN"], ["Bob with bangs", "WOMEN"], ["Italian bob", "WOMEN"], ["Wavy lob", "WOMEN"], ["Bixie cut", "WOMEN"], ["Long pixie", "WOMEN"], ["Curly pixie", "WOMEN"], ["Undercut pixie", "WOMEN"], ["Cropped buzz", "WOMEN"], ["Straight bangs", "WOMEN"], ["Side bangs", "WOMEN"], ["Birkin bangs", "WOMEN"], ["Micro bangs", "WOMEN"], ["See-through bangs", "WOMEN"], ["V-cut layers", "WOMEN"], ["U-cut", "WOMEN"], ["One-length cut", "WOMEN"], ["Feathered layers", "WOMEN"], ["Octopus cut", "WOMEN"], ["Jellyfish cut", "WOMEN"], ["S-wave perm", "WOMEN"], ["Body wave", "WOMEN"], ["Crimped hair", "WOMEN"], ["Hollywood waves", "WOMEN"], ["Spiral curls", "WOMEN"], ["Perm curls", "WOMEN"], ["Natural afro", "WOMEN"], ["Knotless braids", "WOMEN"], ["Cornrow braids", "WOMEN"], ["French braid", "WOMEN"], ["Dutch braids", "WOMEN"], ["Fishtail braid", "WOMEN"], ["Side braid", "WOMEN"], ["Crown braid", "WOMEN"], ["Low ponytail", "WOMEN"], ["Side ponytail", "WOMEN"], ["Pigtails", "WOMEN"], ["Space buns", "WOMEN"], ["Ballerina bun", "WOMEN"], ["Low chignon", "WOMEN"], ["Half-up half-down", "WOMEN"], ["Faux locs", "WOMEN"], ["Waterfall braid", "WOMEN"],
  ["Mullet", "UNISEX"], ["Curly top", "UNISEX"], ["Bowl cut", "UNISEX"], ["Slick back", "UNISEX"], ["Messy waves", "UNISEX"], ["Shaved sides", "UNISEX"],
];
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const COLORS = ["#1B1512", "#4A2F20", "#8A4B2A", "#C9B28A", "#8E2A4D", "#B8BCC8"];

interface K extends KioskDetail { reportedStatus: string; commands: Array<{ type: CommandType; delivered: boolean }>; hb: HeartbeatRow[] }
interface S { id: string; kioskId: string; startedAt: Date; endedAt: Date | null; styleId: string | null; colorHex: string | null; printed: boolean; sentToPhone: boolean }

export const DEMO_ADMIN = { email: "admin@demo.test", password: "demo-password-123" };
export const DEMO_DEV = { email: "dev@demo.test", password: "demo-password-123" };
export const DEMO_VIEWER = { email: "viewer@demo.test", password: "demo-password-123" };

/** In-memory backend with seeded sample data. Deterministic, with an injectable clock. */
export class DemoAdminApi implements AdminApi {
  readonly demo = true;
  private me: Profile | null = null;
  private kiosks: K[] = []; private styleList: Array<Style> = []; private events: S[] = [];
  private off = new Map<string, Set<string>>(); // styleId -> kiosks it is disabled on
  private cfg: Settings = { idleTimeoutS: 60, photoRetentionMin: 15, previewDailyCap: 300, aiMonthlyLimit: 100, defaultLanguage: "en", defaultTheme: "dark" };
  private users: Array<AdminUser & { password: string }> = [
    { id: "u1", ...DEMO_ADMIN, role: "admin" }, { id: "u2", ...DEMO_VIEWER, role: "viewer" }, { id: "u3", ...DEMO_DEV, role: "developer" },
  ];
  private log: ActivityRow[] = [];
  private note(action: string, target: string, label: string) { this.log.push({ id: this.log.length + 1, at: this.now().toISOString(), actor: this.me?.email ?? "Server", action, target, label }); }
  private latest: string | null = null;
  private seq = 1000; // above the seeded style ids

  constructor(private now: () => Date = () => new Date(), seedRandom = 7) {
    let r = seedRandom; const rnd = () => ((r = (r * 1664525 + 1013904223) % 4294967296) / 4294967296);
    this.styleList = NAMES.map(([name, category], i) => ({ id: `s${i + 1}`, slug: slug(name), name, category, thumbnailUrl: null, enabled: true, sortOrder: i % 6, length: "short", texture: "straight" }));
    for (let n = 1; n <= 15; n++) {
      const ago = n === 7 || n === 12 ? 3 * 3600 : n === 15 ? 2 * 86400 : n;
      this.kiosks.push({
        id: `k${n}`, name: `Kiosk ${String(n).padStart(2, "0")}`, site: ["SM Megamall", "Greenbelt 5", "Ayala Malls Cloverleaf", "Robinsons Galleria", "SM North EDSA"][n % 5],
        status: "online", lastSeenAt: new Date(now().getTime() - ago * 1000).toISOString(), version: n === 4 || n === 9 ? "1.3.2" : "1.4.0",
        printerOk: n !== 11, paperLow: n === 3 || n === 13, retired: false, pairingCode: null, createdAt: now().toISOString(), isSample: true,
        reportedStatus: n === 6 ? "updating" : "online", commands: [], hb: [],
      });
    }
    for (let i = 0; i < 420; i++) {
      const start = new Date(now().getTime() - Math.pow(rnd(), 1.6) * 6.9 * 86400_000);
      this.events.push({ id: `e${i}`, kioskId: `k${1 + Math.floor(rnd() * 15)}`, startedAt: start, endedAt: new Date(start.getTime() + (60 + Math.floor(rnd() * 120)) * 1000),
        styleId: `s${1 + Math.floor(rnd() * 18)}`, colorHex: COLORS[Math.floor(rnd() * 6)], printed: rnd() < 0.35, sentToPhone: rnd() < 0.25 });
    }
    this.refresh();
  }

  private refresh() { for (const k of this.kiosks) k.status = deriveStatus({ lastSeenAt: k.lastSeenAt, reportedStatus: k.reportedStatus, retired: k.retired }, this.now()); }
  private staff() { if (!this.me) throw new Error("forbidden"); }
  private admin() { if (this.me?.role !== "admin" && this.me?.role !== "developer") throw new Error("forbidden"); }
  private pub = (k: K): FleetKiosk => ({ id: k.id, name: k.name, site: k.site, status: k.status, lastSeenAt: k.lastSeenAt, version: k.version, printerOk: k.printerOk, paperLow: k.paperLow, retired: k.retired });
  private newCode() { return Array.from({ length: 8 }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 31)]).join(""); }
  private dayStart() { const d = new Date(this.now()); d.setHours(0, 0, 0, 0); return d; }

  private reloads: Array<{ at: string; branch: string; images: number }> = [];
  private requests: ReloadRequest[] = [];
  private dev() { if (this.me?.role !== "developer") throw new Error("forbidden"); }
  async credits(): Promise<BranchCredit[]> {
    this.staff();
    const month = dayOf(this.now()).slice(0, 7);
    const branchOf = (id: string) => this.kiosks.find((k) => k.id === id)?.site.trim() || "No branch";
    const names = new Set(this.kiosks.filter((k) => !k.retired).map((k) => k.site.trim() || "No branch"));
    this.requests.filter((r) => r.status === "pending").forEach((r) => names.add(r.branch));
    const lim = this.cfg.aiMonthlyLimit;
    return [...names].sort().map((branch) => {
      const used = this.events.filter((e) => dayOf(e.startedAt).startsWith(month) && branchOf(e.kioskId) === branch).length;
      const reloaded = this.reloads.filter((r) => r.branch === branch && dayOf(new Date(r.at)).startsWith(month)).reduce((a, r) => a + r.images, 0);
      const q = this.requests.find((r) => r.branch === branch && r.status === "pending");
      return { branch, kiosks: this.kiosks.filter((k) => !k.retired && (k.site.trim() || "No branch") === branch).length, used, monthlyLimit: lim, reloaded, allowance: lim + reloaded,
        request: q ? { id: q.id, images: q.images, by: q.by, at: q.at } : null };
    });
  }
  async requestReload(branch: string, images: number, pay: ReloadPayment) {
    this.admin(); const e = validateReloadImages(images) ?? validateReloadPayment(pay); if (e) throw new Error(e);
    const reference = pay.reference.replace(/\s/g, "");
    if (this.requests.some((r) => r.branch === branch && r.status === "pending")) throw new Error("This branch already has a reload request waiting.");
    if (this.requests.some((r) => r.status !== "declined" && r.pay?.reference === reference)) throw new Error("This GCash reference number was already used for another reload.");
    this.requests.unshift({ id: `rq${++this.seq}`, branch, images, by: this.me!.email, at: this.now().toISOString(), status: "pending", decidedBy: null, decidedAt: null, pay: { reference, amount: pay.amount, billName: pay.billName.trim(), billTin: pay.billTin.trim(), billAddress: pay.billAddress.trim(), billEmail: pay.billEmail.trim() } });
    this.note("insert", "reload_requests", `${branch}: ${images} AI images (pending)`);
  }
  async reloadRequests() { this.admin(); return this.requests.map((r) => ({ ...r })); }
  async decideReload(id: string, approve: boolean) {
    this.dev(); const r = this.requests.find((x) => x.id === id && x.status === "pending"); if (!r) throw new Error("not_pending");
    Object.assign(r, { status: approve ? "approved" : "declined", decidedBy: this.me!.email, decidedAt: this.now().toISOString() });
    if (approve) this.reloads.push({ at: this.now().toISOString(), branch: r.branch, images: r.images });
  }
  async addReload(branch: string, images: number) {
    this.dev(); const e = validateReloadImages(images); if (e) throw new Error(e);
    this.reloads.push({ at: this.now().toISOString(), branch, images }); this.note("insert", "ai_reloads", `${branch}: +${images} AI images`);
  }
  async usage(): Promise<UsageDay[]> {
    this.staff();
    const per = new Map<string, number>();
    for (const e of this.events) { const d = dayOf(e.startedAt); per.set(d, (per.get(d) ?? 0) + 1); }
    return [...per].sort((a, b) => b[0].localeCompare(a[0])).map(([day, images]) => ({ day, images }));
  }

  /** Test helper: a kiosk reports in. */
  simulateHeartbeat(id: string, over: Partial<{ version: string; status: string; paperLow: boolean; printerOk: boolean }> = {}) {
    const k = this.kiosks.find((x) => x.id === id)!;
    k.lastSeenAt = this.now().toISOString(); k.reportedStatus = over.status ?? "online";
    if (over.version) k.version = over.version; if (over.paperLow !== undefined) k.paperLow = over.paperLow; if (over.printerOk !== undefined) k.printerOk = over.printerOk;
    k.hb.unshift({ at: k.lastSeenAt, version: k.version, status: k.reportedStatus, uptimeS: 100 });
    this.refresh();
  }

  async signIn(email: string, password: string) {
    const u = this.users.find((x) => x.email === email.trim().toLowerCase() && x.password === password);
    if (!u) throw new Error("Wrong email or password.");
    return (this.me = { id: u.id, email: u.email, role: u.role });
  }
  async signOut() { this.me = null; }
  async session() { return this.me; }

  async overview() {
    this.staff(); this.refresh();
    const live = this.kiosks.filter((k) => !k.retired).map(this.pub);
    const today = this.events.filter((e) => e.startedAt >= this.dayStart());
    const done = today.filter((e) => e.endedAt);
    return {
      kiosksTotal: live.length, kiosksOnline: live.filter((k) => k.status === "online" || k.status === "updating").length,
      needsAttention: live.filter(needsAttention).length, sessionsToday: today.length, printsToday: today.filter((e) => e.printed).length,
      avgSessionS: done.length ? Math.round(done.reduce((a, e) => a + (e.endedAt!.getTime() - e.startedAt.getTime()) / 1000, 0) / done.length) : 0,
      isSample: this.kiosks.some((k) => k.isSample),
    };
  }
  async fleet(includeRetired = false) { this.staff(); this.refresh(); return this.kiosks.filter((k) => includeRetired || !k.retired).map(this.pub).sort((a, b) => a.name.localeCompare(b.name)); }
  async sessionsByDay(days: number) {
    this.staff();
    return Array.from({ length: days }, (_, i) => {
      const d = this.dayStart(); d.setDate(d.getDate() - (days - 1 - i)); const e = new Date(d); e.setDate(e.getDate() + 1);
      return { day: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, sessions: this.events.filter((x) => x.startedAt >= d && x.startedAt < e).length };
    });
  }
  async popular(n: number) {
    this.staff(); const c = new Map<string, number>();
    for (const e of this.events) if (e.styleId) c.set(e.styleId, (c.get(e.styleId) ?? 0) + 1);
    return [...c].map(([id, uses]) => ({ styleId: id, name: this.styleList.find((s) => s.id === id)?.name ?? "?", uses })).sort((a, b) => b.uses - a.uses || a.name.localeCompare(b.name)).slice(0, n);
  }
  async alerts(): Promise<Alert[]> {
    this.staff(); this.refresh(); const out: Alert[] = [];
    for (const k of this.kiosks.filter((x) => !x.retired)) {
      if (k.status === "offline" && k.lastSeenAt) out.push({ kind: "offline", kioskId: k.id, kioskName: k.name, message: `Offline since ${new Date(k.lastSeenAt).toLocaleString()}` });
      if (!k.printerOk) out.push({ kind: "printer", kioskId: k.id, kioskName: k.name, message: "Printer problem" });
      if (k.paperLow) out.push({ kind: "paper", kioskId: k.id, kioskName: k.name, message: "Paper low" });
      if (this.latest && k.version !== this.latest) out.push({ kind: "update", kioskId: k.id, kioskName: k.name, message: `New version ${this.latest} available` });
    }
    return out;
  }
  async pushUpdate(version: string) {
    this.admin(); if (!version || version.length > 40) throw new Error("Enter a version (1 to 40 characters).");
    this.latest = version; return this.kiosks.filter((k) => !k.retired).length;
  }
  async clearSample() { this.admin(); const ids = new Set(this.kiosks.filter((k) => k.isSample).map((k) => k.id)); this.kiosks = this.kiosks.filter((k) => !ids.has(k.id)); this.events = this.events.filter((e) => !ids.has(e.kioskId)); return ids.size; }

  async addKiosk(name: string, site: string) {
    this.admin(); name = name.trim(); if (!name || name.length > 80) throw new Error("Name is required (80 characters max).");
    const k: K = { id: `k${++this.seq}`, name, site: site.trim(), status: "offline", lastSeenAt: null, version: null, printerOk: true, paperLow: false, retired: false,
      pairingCode: this.newCode(), createdAt: this.now().toISOString(), isSample: false, reportedStatus: "offline", commands: [], hb: [] };
    this.kiosks.push(k); return k;
  }
  async kiosk(id: string) { this.staff(); this.refresh(); const k = this.kiosks.find((x) => x.id === id); if (!k) throw new Error("Kiosk not found."); return { ...k }; }
  async updateKiosk(id: string, p: { name: string; site: string }) { this.admin(); const k = await this.kiosk(id); if (!p.name.trim()) throw new Error("Name is required."); Object.assign(this.kiosks.find((x) => x.id === k.id)!, { name: p.name.trim(), site: p.site.trim() }); }
  async setRetired(id: string, retired: boolean) { this.admin(); this.kiosks.find((x) => x.id === id)!.retired = retired; this.refresh(); }
  async deleteKiosk(id: string) { this.admin(); this.kiosks = this.kiosks.filter((k) => k.id !== id); this.events = this.events.filter((e) => e.kioskId !== id); }
  async resetPairing(id: string) { this.admin(); const k = this.kiosks.find((x) => x.id === id)!; k.pairingCode = this.newCode(); k.lastSeenAt = null; k.status = "offline"; return k.pairingCode; }
  async sendCommand(id: string, type: CommandType) { this.admin(); this.kiosks.find((x) => x.id === id)!.commands.push({ type, delivered: false }); }
  async heartbeats(id: string, limit: number) { this.staff(); return this.kiosks.find((x) => x.id === id)!.hb.slice(0, limit); }
  pendingCommands(id: string) { return this.kiosks.find((x) => x.id === id)!.commands.filter((c) => !c.delivered).map((c) => c.type); }

  async styles() { this.staff(); return this.styleList.map((s) => ({ ...s })); }
  async saveStyle(i: StyleInput) {
    this.admin(); const name = i.name.trim(); if (!name || name.length > 80) throw new Error("Name is required (80 characters max).");
    const ex = i.id ? this.styleList.find((s) => s.id === i.id) : undefined;
    if (ex) { Object.assign(ex, { name, category: i.category, enabled: i.enabled, length: i.length ?? null, texture: i.texture ?? null, thumbnailUrl: i.thumbnailUrl === undefined ? ex.thumbnailUrl : i.thumbnailUrl }); return { ...ex }; }
    const base = slug(name); let sl = base, n = 2; while (this.styleList.some((s) => s.slug === sl)) sl = `${base}-${n++}`;
    const s: Style = { id: `s${++this.seq}`, slug: sl, name, category: i.category, thumbnailUrl: i.thumbnailUrl ?? null, enabled: i.enabled, length: i.length ?? null, texture: i.texture ?? null, sortOrder: this.styleList.filter((x) => x.category === i.category).length };
    this.styleList.push(s); return { ...s };
  }
  async deleteStyle(id: string) { this.admin(); this.styleList = this.styleList.filter((s) => s.id !== id); this.off.delete(id); for (const e of this.events) if (e.styleId === id) e.styleId = null; }
  async uploadThumbnail(file: File) {
    this.admin(); if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("Use a PNG, JPEG or WebP image."); if (file.size > 1024 * 1024) throw new Error("Image must be 1 MB or smaller.");
    return `https://demo.invalid/thumbnails/${encodeURIComponent(file.name)}`;
  }
  async disabledKiosks(styleId: string) { this.staff(); return [...(this.off.get(styleId) ?? [])]; }
  async setKioskStyle(styleId: string, kioskId: string, enabled: boolean) { this.admin(); const s = this.off.get(styleId) ?? new Set(); if (enabled) s.delete(kioskId); else s.add(kioskId); this.off.set(styleId, s); }

  async sessions(page: number, pageSize: number, range: Range = {}) {
    this.staff();
    const all = await this.allSessions(range);
    return { rows: all.slice(page * pageSize, (page + 1) * pageSize), total: all.length };
  }
  async allSessions(range: Range = {}) {
    this.staff();
    return [...this.events].sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
      .filter((e) => (!range.from || dayOf(e.startedAt) >= range.from) && (!range.to || dayOf(e.startedAt) <= range.to))
      .map((e): SessionRow => ({
        id: e.id, kioskName: this.kiosks.find((k) => k.id === e.kioskId)?.name ?? "?", startedAt: e.startedAt.toISOString(),
        durationS: e.endedAt ? Math.round((e.endedAt.getTime() - e.startedAt.getTime()) / 1000) : null,
        styleName: this.styleList.find((s) => s.id === e.styleId)?.name ?? null, colorHex: e.colorHex, printed: e.printed, sentToPhone: e.sentToPhone,
      }));
  }
  async previewStats(from?: string): Promise<PreviewStat[]> {
    this.staff();
    const today = dayOf(this.now());
    if (from && today < from) return [];
    return [
      { day: today, kioskId: "k1", kioskName: "Kiosk 01", outcome: "ok", n: 18 },
      { day: today, kioskId: "k1", kioskName: "Kiosk 01", outcome: "provider_timeout", n: 2 },
      { day: today, kioskId: "k2", kioskName: "Kiosk 02", outcome: "ok", n: 9 },
    ];
  }
  async activity() { this.admin(); return [...this.log].reverse(); }
  async changePassword(next: string) {
    this.staff();
    if (next.length < 12) throw new Error("Password must be at least 12 characters.");
    this.users.find((u) => u.id === this.me!.id)!.password = next;
  }

  async settings() { this.staff(); return { ...this.cfg }; }
  async saveSettings(s: Settings) { this.admin(); const e = validateSettings(s); if (e) throw new Error(e); if (s.aiMonthlyLimit !== this.cfg.aiMonthlyLimit && this.me!.role !== "developer") throw new Error("Only the developer can change the monthly AI limit."); this.cfg = { ...s }; this.note("update", "settings", "kiosk settings"); }
  async admins() { this.admin(); return this.users.filter((u) => u.role !== "developer" || this.me!.role === "developer").map(({ id, email, role }) => ({ id, email, role })); }
  private guardDev(...roles: Array<Role | undefined>) { if (roles.includes("developer") && this.me!.role !== "developer") throw new Error("Only the developer can do that."); }
  async createAdmin(email: string, password: string, role: Role) {
    this.admin(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email."); if (password.length < 12) throw new Error("Password must be at least 12 characters.");
    if (this.users.some((u) => u.email === email.toLowerCase())) throw new Error("That email already has an account.");
    if (role === "developer") throw new Error("Make a developer from an existing user's role instead."); // live: the admin function takes admin or staff only
    this.users.push({ id: `u${++this.seq}`, email: email.toLowerCase(), password, role });
  }
  async setAdminRole(id: string, role: Role) { this.admin(); if (id === this.me!.id) throw new Error("You can't change your own role."); const u = this.users.find((x) => x.id === id)!; this.guardDev(role, u.role); u.role = role; }
  async deleteAdmin(id: string) { this.admin(); if (id === this.me!.id) throw new Error("You can't remove yourself."); this.guardDev(this.users.find((u) => u.id === id)?.role); this.users = this.users.filter((u) => u.id !== id); }
}
