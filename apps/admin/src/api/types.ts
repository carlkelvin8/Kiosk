export type Role = "admin" | "viewer" | "developer";
/** Admins and the developer can change things; staff (viewer) can only look. */
export const canEditRole = (r: Role | undefined) => r === "admin" || r === "developer";
export interface Profile { id: string; email: string; role: Role }
export type FleetStatus = "online" | "updating" | "offline" | "retired";
export interface FleetKiosk { id: string; name: string; site: string; status: FleetStatus; lastSeenAt: string | null; version: string | null; printerOk: boolean; paperLow: boolean; retired: boolean }
export interface KioskDetail extends FleetKiosk { pairingCode: string | null; createdAt: string; isSample: boolean }
export interface Overview { kiosksTotal: number; kiosksOnline: number; needsAttention: number; sessionsToday: number; printsToday: number; avgSessionS: number; isSample: boolean }
export interface DayCount { day: string; sessions: number }
export interface Popular { styleId: string; name: string; uses: number }
export interface Alert { kind: "offline" | "printer" | "paper" | "update"; kioskId: string; kioskName: string; message: string }
export type Category = "MEN" | "WOMEN" | "UNISEX";
export interface Style { id: string; slug: string; name: string; category: Category; thumbnailUrl: string | null; enabled: boolean; sortOrder: number; length: string | null; texture: string | null }
export interface StyleInput { id?: string; name: string; category: Category; enabled: boolean; thumbnailUrl?: string | null; length?: string | null; texture?: string | null }
export interface SessionRow { id: string; kioskName: string; startedAt: string; durationS: number | null; styleName: string | null; colorHex: string | null; printed: boolean; sentToPhone: boolean }
export interface Settings { idleTimeoutS: number; photoRetentionMin: number; previewDailyCap: number; aiMonthlyLimit: number; defaultLanguage: "en" | "fil"; defaultTheme: "dark" | "light" }
export interface AdminUser { id: string; email: string; role: Role }
export interface HeartbeatRow { at: string; version: string | null; status: string; uptimeS: number }
export interface UsageDay { day: string; images: number }
/** One branch's AI images this month (Philippine time). A branch is a kiosk's site. */
export interface BranchCredit {
  branch: string; kiosks: number; used: number; monthlyLimit: number; reloaded: number; allowance: number;
  /** The open reload request, if the client asked for one. */
  request: { id: string; images: number; by: string; at: string } | null;
}
/** What the client sends with a reload: the GCash payment and who the invoice is for. */
export interface ReloadPayment { reference: string; amount: number; billName: string; billTin: string; billAddress: string; billEmail: string }
export interface ReloadRequest { id: string; branch: string; images: number; by: string; at: string; status: "pending" | "approved" | "declined"; decidedBy: string | null; decidedAt: string | null; pay: ReloadPayment | null }
/** Inclusive local days, YYYY-MM-DD. */
export interface Range { from?: string; to?: string }
export interface PreviewStat { day: string; kioskId: string; kioskName: string; outcome: string; n: number }
export interface ActivityRow { id: number; at: string; actor: string; action: string; target: string; label: string }
export type CommandType = "restart" | "reload";

export const ONLINE_WINDOW_S = 150;

/** Same rule as public.fleet() in SQL: online under 150 seconds, offline otherwise, updating when the kiosk says so. */
export function deriveStatus(k: { lastSeenAt: string | null; reportedStatus: string; retired: boolean }, now: Date): FleetStatus {
  if (k.retired) return "retired";
  if (!k.lastSeenAt || now.getTime() - Date.parse(k.lastSeenAt) > ONLINE_WINDOW_S * 1000) return "offline";
  return k.reportedStatus === "updating" ? "updating" : "online";
}
export const needsAttention = (k: FleetKiosk) => k.status === "offline" || k.paperLow || !k.printerOk;

export function validateSettings(s: Settings): string | null {
  if (!Number.isInteger(s.idleTimeoutS) || s.idleTimeoutS < 15 || s.idleTimeoutS > 600) return "Idle timeout must be 15 to 600 seconds.";
  if (!Number.isInteger(s.previewDailyCap) || s.previewDailyCap < 10 || s.previewDailyCap > 5000) return "Daily previews per kiosk must be 10 to 5000.";
  if (!Number.isInteger(s.aiMonthlyLimit) || s.aiMonthlyLimit < 10 || s.aiMonthlyLimit > 1000000) return "Monthly AI images must be 10 to 1,000,000.";
  if (!Number.isInteger(s.photoRetentionMin) || s.photoRetentionMin < 5 || s.photoRetentionMin > 60) return "Phone link retention must be 5 to 60 minutes.";
  return null;
}

/** "1,500", "1500.50", "₱ 1,500.00" -> number; anything else (e.g. "1500,50", "1.5.0", "0.004") -> NaN. */
export function parseAmount(s: string): number {
  const t = s.replace(/[₱\s]/g, "").replace(/^PHP/i, "");
  if (!/^(\d{1,3}(,\d{3})+|\d+)(\.\d{1,2})?$/.test(t)) return NaN;
  return Number(t.replace(/,/g, ""));
}

/** Date and time in Philippine time, like the months the reloads count toward. */
export const phTime = (iso: string) => new Date(iso).toLocaleString("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function validateReloadPayment(p: ReloadPayment): string | null {
  if (!/^[0-9]{6,20}$/.test(p.reference.replace(/\s/g, ""))) return "Enter the GCash reference number (numbers only, from the GCash receipt).";
  if (!(p.amount >= 1) || p.amount > 10000000) return "Enter the amount you paid in pesos, like 1,500 or 1500.50.";
  if (p.billName.trim().length < 2 || p.billName.length > 160) return "Enter the name or company for the invoice.";
  if (p.billTin.trim() && !/^[0-9-]{9,20}$/.test(p.billTin.trim())) return "TIN should be numbers, like 123-456-789-000.";
  if (p.billAddress.trim().length < 5 || p.billAddress.length > 300) return "Enter the billing address.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.billEmail.trim())) return "Enter the email where the invoice should go.";
  return null;
}

/** Image counts for the Usage page, from the daily totals. */
export function countImages(days: UsageDay[], today: string) {
  const sum = (list: UsageDay[]) => list.reduce((a, d) => a + d.images, 0);
  return { today: sum(days.filter((d) => d.day === today)), month: sum(days.filter((d) => d.day.startsWith(today.slice(0, 7)))), total: sum(days) };
}

/** How close this month's AI images are to the monthly allowance: "low" from 80%, "out" at 100%. */
export const CREDIT_WARN_AT = 0.8;
export function creditLevel(used: number, limit: number): "ok" | "low" | "out" {
  if (!(limit > 0)) return used > 0 || limit === 0 ? "out" : "ok"; // nothing allowed: AI previews are paused
  return used >= limit ? "out" : used >= limit * CREDIT_WARN_AT ? "low" : "ok";
}

/** Everything the dashboard needs. Real: Supabase. Demo: in-memory (used without a backend and in tests). */
export interface AdminApi {
  readonly demo: boolean;
  signIn(email: string, password: string): Promise<Profile>;
  signOut(): Promise<void>;
  session(): Promise<Profile | null>;

  overview(): Promise<Overview>;
  fleet(includeRetired?: boolean): Promise<FleetKiosk[]>;
  sessionsByDay(days: number): Promise<DayCount[]>;
  popular(n: number): Promise<Popular[]>;
  alerts(): Promise<Alert[]>;
  pushUpdate(version: string): Promise<number>;
  clearSample(): Promise<number>;

  addKiosk(name: string, site: string): Promise<KioskDetail>;
  kiosk(id: string): Promise<KioskDetail>;
  updateKiosk(id: string, patch: { name: string; site: string }): Promise<void>;
  setRetired(id: string, retired: boolean): Promise<void>;
  deleteKiosk(id: string): Promise<void>;
  resetPairing(id: string): Promise<string>;
  sendCommand(id: string, type: CommandType): Promise<void>;
  heartbeats(id: string, limit: number): Promise<HeartbeatRow[]>;

  styles(): Promise<Style[]>;
  saveStyle(s: StyleInput): Promise<Style>;
  deleteStyle(id: string): Promise<void>;
  uploadThumbnail(file: File): Promise<string>;
  disabledKiosks(styleId: string): Promise<string[]>;
  setKioskStyle(styleId: string, kioskId: string, enabled: boolean): Promise<void>;

  sessions(page: number, pageSize: number, range?: Range): Promise<{ rows: SessionRow[]; total: number }>;
  /** Every session in the range, newest first, for export and insights. */
  allSessions(range?: Range): Promise<SessionRow[]>;
  previewStats(from?: string): Promise<PreviewStat[]>;
  /** Admins only. */
  activity(): Promise<ActivityRow[]>;
  changePassword(next: string): Promise<void>;

  usage(): Promise<UsageDay[]>;
  /** AI credits per branch this month. */
  credits(): Promise<BranchCredit[]>;
  /** Admins: ask the developer to reload a branch. */
  requestReload(branch: string, images: number, pay: ReloadPayment): Promise<void>;
  /** Admins and the developer (they include payment and invoice details, so not staff). */
  reloadRequests(): Promise<ReloadRequest[]>;
  /** Developer only: approve (adds the images to the branch now) or decline. */
  decideReload(id: string, approve: boolean): Promise<void>;
  /** Developer only: add images to a branch without a request. */
  addReload(branch: string, images: number): Promise<void>;

  settings(): Promise<Settings>;
  saveSettings(s: Settings): Promise<void>;
  admins(): Promise<AdminUser[]>;
  createAdmin(email: string, password: string, role: Role): Promise<void>;
  setAdminRole(id: string, role: Role): Promise<void>;
  deleteAdmin(id: string): Promise<void>;
}

export function validateReloadImages(n: number): string | null {
  return Number.isInteger(n) && n >= 1 && n <= 100000 ? null : "Reload must be 1 to 100,000 images.";
}
