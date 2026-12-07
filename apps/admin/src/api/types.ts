export type Role = "admin" | "viewer";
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
export interface Settings { idleTimeoutS: number; photoRetentionMin: number; previewDailyCap: number; defaultLanguage: "en" | "fil"; defaultTheme: "dark" | "light" }
export interface AdminUser { id: string; email: string; role: Role }
export interface HeartbeatRow { at: string; version: string | null; status: string; uptimeS: number }
export interface Reload { id: string; amountUsd: number; at: string }
export interface UsageDay { day: string; images: number; costUsd: number }
/** Where the costs come from: OpenAI itself, our price x images, or estimates because OpenAI could not be read. */
export type CostSource = "openai" | "estimate" | "error";
export interface Usage { costPerImageUsd: number; days: UsageDay[]; reloads: Reload[]; source?: CostSource }
export interface ActualCosts { from: string; days: Array<{ day: string; costUsd: number }> }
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
  if (!Number.isInteger(s.photoRetentionMin) || s.photoRetentionMin < 5 || s.photoRetentionMin > 60) return "Phone link retention must be 5 to 60 minutes.";
  return null;
}

/**
 * Replace estimated costs with what OpenAI billed. Days before `actual.from` keep the estimate, and so does
 * today until OpenAI has reported it, so a late report never looks like free images.
 */
export function withActualCosts(u: Usage, actual: ActualCosts, today: string): Usage {
  const billed = new Map(actual.days.map((d) => [d.day, d.costUsd]));
  const days = u.days.map((d) => (d.day < actual.from ? d : { ...d, costUsd: billed.get(d.day) ?? (d.day === today ? d.costUsd : 0) }));
  const known = new Set(u.days.map((d) => d.day));
  for (const [day, costUsd] of billed) if (!known.has(day)) days.push({ day, images: 0, costUsd });
  return { ...u, source: "openai", days: days.sort((a, b) => b.day.localeCompare(a.day)) };
}

/** Budget. Spend counts from the day of the first reload, so older testing is not charged against it. */
export function summarizeUsage(u: Usage, today: string) {
  const since = u.reloads.map((r) => r.at.slice(0, 10)).sort()[0] ?? null;
  const loaded = u.reloads.reduce((a, r) => a + r.amountUsd, 0);
  const spent = since ? u.days.filter((d) => d.day >= since).reduce((a, d) => a + d.costUsd, 0) : 0;
  const remaining = loaded - spent;
  return {
    since, loaded, spent, remaining,
    imagesLeft: u.costPerImageUsd > 0 ? Math.max(0, Math.floor(remaining / u.costPerImageUsd + 1e-9)) : 0,
    imagesTotal: u.days.reduce((a, d) => a + d.images, 0),
    imagesToday: u.days.find((d) => d.day === today)?.images ?? 0,
    imagesMonth: u.days.filter((d) => d.day.startsWith(today.slice(0, 7))).reduce((a, d) => a + d.images, 0),
    level: !loaded ? "none" as const : remaining <= 0 ? "empty" as const : remaining <= Math.max(1, loaded * 0.2) ? "low" as const : "ok" as const,
  };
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

  usage(): Promise<Usage>;
  addReload(amountUsd: number): Promise<void>;
  deleteReload(id: string): Promise<void>;
  setCostPerImage(usd: number): Promise<void>;

  settings(): Promise<Settings>;
  saveSettings(s: Settings): Promise<void>;
  admins(): Promise<AdminUser[]>;
  createAdmin(email: string, password: string, role: Role): Promise<void>;
  setAdminRole(id: string, role: Role): Promise<void>;
  deleteAdmin(id: string): Promise<void>;
}
