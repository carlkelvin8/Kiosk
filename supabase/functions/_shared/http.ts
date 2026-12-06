import type { Env } from "./types.ts";

export const MAX_JSON = 16 * 1024;
export const MAX_IMAGE = 5 * 1024 * 1024;

export class HttpError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}

export function corsHeaders(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get("origin");
  // Locked to configured origins. Never "*".
  if (!origin || !env.allowedOrigins.includes(origin)) return { Vary: "Origin" };
  return {
    "Access-Control-Allow-Origin": origin, Vary: "Origin",
    "Access-Control-Allow-Headers": "content-type, x-kiosk-id, x-kiosk-secret",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Max-Age": "600",
  };
}

export function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...extra } });
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_JSON) throw new HttpError(413, "too_large");
  const text = await req.text();
  if (text.length > MAX_JSON) throw new HttpError(413, "too_large");
  try {
    const v = JSON.parse(text);
    if (v === null || typeof v !== "object" || Array.isArray(v)) throw 0;
    return v as Record<string, unknown>;
  } catch { throw new HttpError(400, "bad_json"); }
}

export async function readForm(req: Request): Promise<FormData> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_IMAGE + 4096) throw new HttpError(413, "too_large");
  try { return await req.formData(); } catch { throw new HttpError(400, "bad_form"); }
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const HEX = /^#[0-9A-Fa-f]{6}$/;

export function str(v: unknown, max: number): string {
  if (typeof v !== "string" || v.length === 0 || v.length > max) throw new HttpError(400, "invalid_input");
  return v;
}
export function bool(v: unknown, fallback = false): boolean {
  if (v === undefined || v === null) return fallback;
  if (typeof v !== "boolean") throw new HttpError(400, "invalid_input");
  return v;
}

/** Magic-byte sniff: the declared content type is not trusted. */
export function sniffImage(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 12 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

export async function fileBytes(form: FormData, field: string): Promise<Uint8Array> {
  const f = form.get(field);
  if (!(f instanceof Blob) || f.size === 0) throw new HttpError(400, "missing_file");
  if (f.size > MAX_IMAGE) throw new HttpError(413, "too_large");
  return new Uint8Array(await f.arrayBuffer());
}
