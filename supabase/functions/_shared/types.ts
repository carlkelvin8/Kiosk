export interface KioskRow { id: string; name: string; retired: boolean; secretHash: string | null }
export interface CatalogStyle { id: string; slug: string; name: string; category: "MEN" | "WOMEN" | "UNISEX"; thumbnailUrl: string | null; sortOrder: number; length?: string | null; texture?: string | null }
export interface Heartbeat { version: string; status: "online" | "updating"; uptimeS: number; printerOk: boolean; paperLow: boolean }
export interface SessionInput { id?: string; startedAt: string; endedAt: string | null; styleId: string | null; colorHex: string | null; printed: boolean; sentToPhone: boolean }
export interface ShareRow { kioskId: string; token: string; objectKey: string; expiresAt: string }

/** Everything the kiosk API needs from the database. SupabaseStore is the real one; tests use a memory one. */
export interface Store {
  pairByCode(code: string, secretHash: string): Promise<{ id: string; name: string } | null>;
  /** Registers a new kiosk with no pairing code (open enrollment). */
  enroll(name: string, secretHash: string): Promise<{ id: string; name: string }>;
  getKiosk(id: string): Promise<KioskRow | null>;
  catalog(kioskId: string): Promise<CatalogStyle[]>;
  settings(): Promise<Record<string, string>>;
  heartbeat(kioskId: string, hb: Heartbeat, at: Date): Promise<void>;
  addSession(kioskId: string, s: SessionInput): Promise<void>;
  styleName(styleId: string): Promise<string | null>;
  addShare(row: ShareRow): Promise<void>;
  /** Pending commands, including ones delivered but never acknowledged for over a minute (a lost response must not lose a command). */
  takeCommands(kioskId: string, at: Date): Promise<Array<{ id: string; type: string }>>;
  ackCommands(kioskId: string, ids: string[], at: Date): Promise<void>;
  /**
   * Counts one preview, in one step: against the branch's monthly allowance (limit plus approved reloads, minus images made)
   * and today's per-kiosk cap. Nothing is counted unless the answer is "ok".
   */
  usePreview(kioskId: string, cap: number): Promise<"ok" | "monthly_limit" | "daily_limit">;
  /** Gives back the monthly image of a preview that failed and made no image. */
  refundPreview(kioskId: string): Promise<void>;
  /** Adds one preview result ("ok" or an error code) to today's totals for the kiosk. */
  recordPreview(kioskId: string, outcome: string): Promise<void>;
  expiredShareKeys(): Promise<string[]>;
  forgetShares(keys: string[]): Promise<void>;
  purgeOldHeartbeats(): Promise<void>;
}

/** Private object storage for the temporary phone-link images. */
export interface Blobs {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  signedUrl(key: string, seconds: number): Promise<string>;
  remove(keys: string[]): Promise<void>;
}

export interface Env {
  allowedOrigins: string[];
  /** "gemini" calls Google's Gemini image model directly; "openai" calls OpenAI's image-edit endpoint; "http" posts to previewUrl (any compatible service). */
  previewProvider?: "gemini" | "openai" | "http";
  previewUrl?: string; previewKey?: string; previewModel?: string;
  /** OPEN_ENROLL=true: new devices register themselves without a pairing code. */
  openEnroll?: boolean;
  serviceRoleKey?: string;
}

export interface Ctx { store: Store; blobs: Blobs; env: Env; now: () => Date; fetch: typeof fetch }
