import { HttpError } from "./http.ts";
import type { Ctx, KioskRow } from "./types.ts";

const enc = new TextEncoder();

export async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", enc.encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function newSecret(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Constant-time string compare. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function authenticate(req: Request, ctx: Ctx): Promise<KioskRow> {
  const id = req.headers.get("x-kiosk-id") ?? "";
  const secret = req.headers.get("x-kiosk-secret") ?? "";
  if (!id || !secret || secret.length > 128) throw new HttpError(401, "unauthorized");
  const k = await ctx.store.getKiosk(id);
  // Same error for unknown kiosk, wrong secret and retired kiosk.
  if (!k || k.retired || !k.secretHash || !safeEqual(await sha256Hex(secret), k.secretHash)) throw new HttpError(401, "unauthorized");
  return k;
}

/** Fixed-window limiter. In-memory per function instance, so best effort; the platform adds its own limits. */
export class RateLimiter {
  private hits = new Map<string, { n: number; reset: number }>();
  constructor(private now: () => Date) {}
  check(key: string, limit: number, windowMs = 60_000) {
    const t = this.now().getTime();
    const h = this.hits.get(key);
    if (!h || h.reset <= t) {
      if (this.hits.size > 5000) for (const [k, v] of this.hits) if (v.reset <= t) this.hits.delete(k);
      this.hits.set(key, { n: 1, reset: t + windowMs });
      return;
    }
    if (++h.n > limit) throw new HttpError(429, "rate_limited");
  }
}
