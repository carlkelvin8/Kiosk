import { HEX, HttpError, UUID, bool, corsHeaders, fileBytes, json, readForm, readJson, sniffImage, str } from "./http.ts";
import { RateLimiter, authenticate, newSecret, sha256Hex } from "./security.ts";
import type { Ctx, Heartbeat, SessionInput } from "./types.ts";

const CODE = /^[A-HJKMNP-Z2-9]{8}$/;
const num = (s: string | undefined, d: number) => { const n = Number(s); return Number.isFinite(n) && n > 0 ? n : d; };

const limiters = new WeakMap<Ctx, RateLimiter>();
const limiter = (ctx: Ctx) => { let l = limiters.get(ctx); if (!l) { l = new RateLimiter(ctx.now); limiters.set(ctx, l); } return l; };

/** One router for the whole kiosk API. Paths are relative to /functions/v1/kiosk. */
export async function handleKiosk(req: Request, ctx: Ctx): Promise<Response> {
  const cors = corsHeaders(req, ctx.env);
  try {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const path = "/" + new URL(req.url).pathname.split("/kiosk").slice(1).join("/kiosk").replace(/^\/+|\/+$/g, "");
    const route = `${req.method} ${path}`;
    // The platform proxy appends the real client address last; earlier entries are client-supplied and spoofable.
    const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() ?? "unknown";
    if (path !== "/pair" && path !== "/enroll") limiter(ctx).check(`ip:${ip}`, 600); // one site may share an address across many kiosks
    let res: Response;
    switch (route) {
      case "POST /pair": limiter(ctx).check(`pair:${ip}`, 10); res = await pair(req, ctx); break;
      case "POST /enroll": limiter(ctx).check(`enroll:${ip}`, 3); res = await enroll(ctx); break;
      case "GET /catalog": { const k = await auth(req, ctx, ip); limiter(ctx).check(`k:${k.id}`, 120); res = await catalog(k.id, ctx); break; }
      case "POST /heartbeat": { const k = await auth(req, ctx, ip); limiter(ctx).check(`k:${k.id}`, 120); res = await heartbeat(req, k.id, ctx); break; }
      case "POST /sessions": { const k = await auth(req, ctx, ip); limiter(ctx).check(`k:${k.id}`, 120); res = await session(req, k.id, ctx); break; }
      case "GET /commands": { const k = await auth(req, ctx, ip); limiter(ctx).check(`k:${k.id}`, 120); res = json({ commands: await ctx.store.takeCommands(k.id, ctx.now()) }); break; }
      case "POST /share": { const k = await auth(req, ctx, ip); limiter(ctx).check(`share:${k.id}`, 20); res = await share(req, k.id, ctx); break; }
      case "POST /preview": { const k = await auth(req, ctx, ip); limiter(ctx).check(`prev:${k.id}`, 30); res = await preview(req, k.id, ctx); break; }
      default: throw new HttpError(404, "not_found");
    }
    for (const [h, v] of Object.entries(cors)) res.headers.set(h, v);
    return res;
  } catch (e) {
    const err = e instanceof HttpError ? e : new HttpError(500, "server_error");
    if (!(e instanceof HttpError)) console.error("kiosk api error", (e as Error)?.message); // never log bodies or images
    return json({ error: err.code }, err.status, cors);
  }
}

/** Failed credentials are counted per address so a secret cannot be guessed at full speed. */
async function auth(req: Request, ctx: Ctx, ip: string) {
  try { return await authenticate(req, ctx); }
  catch (e) { if (e instanceof HttpError && e.status === 401) limiter(ctx).check(`fail:${ip}`, 30); throw e; }
}

async function pair(req: Request, ctx: Ctx) {
  const body = await readJson(req);
  const code = str(body.code, 32).toUpperCase().replace(/[\s-]/g, "");
  if (!CODE.test(code)) throw new HttpError(404, "invalid_code");
  const secret = newSecret();
  // Atomic: only one caller can consume a pairing code.
  const k = await ctx.store.pairByCode(code, await sha256Hex(secret));
  if (!k) throw new HttpError(404, "invalid_code");
  return json({ kioskId: k.id, name: k.name, secret });
}

/** Open enrollment: a new device registers itself with no code. Off unless OPEN_ENROLL=true; 3 a minute per address. */
async function enroll(ctx: Ctx) {
  if (!ctx.env.openEnroll) throw new HttpError(403, "enroll_disabled");
  const secret = newSecret();
  const k = await ctx.store.enroll(`Kiosk ${newSecret().replace(/[^A-Za-z0-9]/g, "").slice(0, 4).toUpperCase()}`, await sha256Hex(secret));
  return json({ kioskId: k.id, name: k.name, secret }, 201);
}

async function catalog(kioskId: string, ctx: Ctx) {
  const [styles, s] = await Promise.all([ctx.store.catalog(kioskId), ctx.store.settings()]);
  return json({
    styles,
    settings: {
      idleTimeoutS: num(s.idle_timeout_s, 60), photoRetentionMin: num(s.photo_retention_min, 15),
      defaultLanguage: s.default_language === "fil" ? "fil" : "en", defaultTheme: s.default_theme === "light" ? "light" : "dark",
    },
  });
}

async function heartbeat(req: Request, kioskId: string, ctx: Ctx) {
  const b = await readJson(req);
  const status = b.status;
  if (status !== "online" && status !== "updating") throw new HttpError(400, "invalid_input");
  const uptime = b.uptime;
  if (typeof uptime !== "number" || !Number.isInteger(uptime) || uptime < 0 || uptime > 3e8) throw new HttpError(400, "invalid_input");
  const hb: Heartbeat = { version: str(b.version, 40), status, uptimeS: uptime, printerOk: bool(b.printerOk, true), paperLow: bool(b.paperLow) };
  const ack = Array.isArray(b.ack) ? b.ack.slice(0, 20) : [];
  if (!ack.every((x) => typeof x === "string" && UUID.test(x))) throw new HttpError(400, "invalid_input");
  const now = ctx.now();
  await ctx.store.heartbeat(kioskId, hb, now);
  await ctx.store.ackCommands(kioskId, ack as string[], now);
  sweep(ctx); // opportunistic cleanup, so expired customer images go even if the scheduler is not set up
  // Commands ride on the heartbeat reply: one request per tick instead of two.
  return json({ ok: true, commands: await ctx.store.takeCommands(kioskId, now) });
}

function isoDate(v: unknown, field: string): string {
  const s = str(v, 40);
  const t = Date.parse(s);
  if (!Number.isFinite(t) || !/^\d{4}-\d\d-\d\dT/.test(s)) throw new HttpError(400, `invalid_${field}`);
  return new Date(t).toISOString();
}

async function session(req: Request, kioskId: string, ctx: Ctx) {
  const b = await readJson(req);
  const startedAt = isoDate(b.startedAt, "startedAt");
  const endedAt = b.endedAt == null ? null : isoDate(b.endedAt, "endedAt");
  const now = ctx.now().getTime();
  if (Date.parse(startedAt) > now + 5 * 60_000) throw new HttpError(400, "invalid_startedAt");
  if (endedAt && (Date.parse(endedAt) < Date.parse(startedAt) || Date.parse(endedAt) - Date.parse(startedAt) > 6 * 3600_000)) throw new HttpError(400, "invalid_endedAt");
  const styleId = b.styleId == null ? null : str(b.styleId, 36);
  if (styleId && !UUID.test(styleId)) throw new HttpError(400, "invalid_styleId");
  const colorHex = b.colorHex == null ? null : str(b.colorHex, 7);
  if (colorHex && !HEX.test(colorHex)) throw new HttpError(400, "invalid_colorHex");
  // Only these fields are accepted. There is nowhere to put an image or personal data.
  const id = b.id == null ? undefined : str(b.id, 36);
  if (id && !UUID.test(id)) throw new HttpError(400, "invalid_id");
  const ev: SessionInput = { ...(id ? { id } : {}), startedAt, endedAt, styleId, colorHex, printed: bool(b.printed), sentToPhone: bool(b.sentToPhone) };
  await ctx.store.addSession(kioskId, ev);
  return json({ ok: true }, 201);
}

async function share(req: Request, kioskId: string, ctx: Ctx) {
  const form = await readForm(req);
  const bytes = await fileBytes(form, "preview");
  const type = sniffImage(bytes);
  if (!type) throw new HttpError(415, "unsupported_type");
  const settings = await ctx.store.settings();
  const minutes = Math.min(num(settings.photo_retention_min, 15), 60);
  const token = newSecret().slice(0, 24);
  const objectKey = `${kioskId}/${token}.${type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg"}`;
  const expiresAt = new Date(ctx.now().getTime() + minutes * 60_000);
  await ctx.blobs.put(objectKey, bytes, type);
  try { await ctx.store.addShare({ kioskId, token, objectKey, expiresAt: expiresAt.toISOString() }); }
  catch (e) { await ctx.blobs.remove([objectKey]).catch(() => {}); throw e; } // never leave an untracked customer image behind
  const url = await ctx.blobs.signedUrl(objectKey, minutes * 60);
  return json({ url, expiresAt: expiresAt.toISOString() }, 201);
}

const COLOR_NAMES: Record<string, string> = {
  "#1B1512": "natural black", "#4A2F20": "dark brown", "#8A4B2A": "chestnut brown",
  "#C9B28A": "ash blonde", "#8E2A4D": "burgundy", "#B8BCC8": "silver grey",
};
const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash-image";

/** Kiosk-sent shade description ("rich red-copper, level 6 (salon dye 6-45)"): plain words only, so it cannot steer the prompt. */
export function cleanColorName(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.replace(/\s+/g, " ").replace(/[^A-Za-z0-9 .,()'&/+-]/g, "").replace(/ +/g, " ").trim().slice(0, 120);
  return t || undefined;
}

export function hairPrompt(styleName: string, colorHex: string, colorName?: string): string {
  const color = colorName ? `${colorName} (swatch ${colorHex})` : COLOR_NAMES[colorHex.toUpperCase()] ?? `the color ${colorHex}`;
  return [
    `Edit this photo of a person. Change ONLY their hairstyle to a "${styleName}" and their hair color to ${color}.`,
    "Keep the face, facial features, skin tone, expression, head pose, clothing, background and lighting exactly the same.",
    "The result must look like a natural, realistic photograph of the same person. Do not add text, watermarks or accessories.",
  ].join(" ");
}

function toBase64(bytes: Uint8Array): string {
  let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromBase64(b64: string): Uint8Array { const s = atob(b64); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; }

/**
 * Turns a provider's error reply into our error, and logs the provider's error code (never the key or the photo)
 * so "no credits" and "bad key" can be told apart from a real rate limit in the function logs.
 */
async function providerError(name: string, upstream: Response): Promise<HttpError> {
  let code = "", detail = "";
  try {
    const e = (await upstream.json())?.error;
    code = String(e?.code ?? e?.status ?? e?.type ?? "").slice(0, 60);
    // A 400's message names the bad parameter; other messages can echo part of the key, so they are not logged.
    if (upstream.status === 400) detail = String(e?.param ?? "").slice(0, 40) + " " + String(e?.message ?? "").slice(0, 200);
  } catch { /* not JSON */ }
  console.error("preview provider error", name, upstream.status, code, detail);
  if (upstream.status === 401 || upstream.status === 403 || /invalid_api_key|PERMISSION_DENIED|UNAUTHENTICATED/.test(code)) return new HttpError(502, "provider_auth");
  if (/insufficient_quota|billing|credit_balance/.test(code)) return new HttpError(402, "provider_no_credit");
  if (upstream.status === 429) return new HttpError(503, "provider_busy");
  if (upstream.status === 400 && /moderation|safety|content_policy/.test(code)) return new HttpError(502, "no_image"); // the safety system refused the photo
  return new HttpError(502, "provider_failed");
}

/** Calls Gemini's image-editing model. The key stays server-side; nothing is stored or logged. */
async function gemini(ctx: Ctx, bytes: Uint8Array, mime: string, styleName: string, colorHex: string, colorName?: string): Promise<Response> {
  const model = ctx.env.previewModel || DEFAULT_GEMINI_MODEL;
  let upstream: Response;
  try {
    upstream = await ctx.fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST", signal: AbortSignal.timeout(45_000),
      headers: { "content-type": "application/json", "x-goog-api-key": ctx.env.previewKey! },
      body: JSON.stringify({
        contents: [{ parts: [{ text: hairPrompt(styleName, colorHex, colorName) }, { inline_data: { mime_type: mime, data: toBase64(bytes) } }] }],
        generationConfig: { responseModalities: ["IMAGE"] },
      }),
    });
  } catch { throw new HttpError(504, "provider_timeout"); }
  if (!upstream.ok) throw await providerError("gemini", upstream);
  let data: { candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string }; inline_data?: { mime_type?: string; data?: string } }> } }> };
  try { data = await upstream.json(); } catch { throw new HttpError(502, "provider_failed"); }
  for (const p of data.candidates?.[0]?.content?.parts ?? []) {
    const d = p.inlineData?.data ?? p.inline_data?.data;
    const t = p.inlineData?.mimeType ?? p.inline_data?.mime_type ?? "image/png";
    if (d && t.startsWith("image/")) return new Response(fromBase64(d) as unknown as BodyInit, { status: 200, headers: { "content-type": t, "cache-control": "no-store" } });
  }
  throw new HttpError(502, "no_image"); // blocked by safety filters, or no face found
}

const DEFAULT_OPENAI_MODEL = "gpt-image-2.5-sunburst"; // gpt-image-1 was shut down on 23 Oct 2026

/** OpenAI image edit. The key stays server-side; nothing is stored or logged. A PREVIEW_MODEL meant for Gemini is ignored here. */
async function openai(ctx: Ctx, bytes: Uint8Array, mime: string, styleName: string, colorHex: string, colorName?: string): Promise<Response> {
  const m = ctx.env.previewModel;
  const model = m && /^gpt-image/.test(m) ? m : DEFAULT_OPENAI_MODEL;
  const out = new FormData();
  out.set("model", model);
  out.set("prompt", hairPrompt(styleName, colorHex, colorName));
  out.set("image", new Blob([bytes as unknown as BlobPart], { type: mime }), `photo.${mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg"}`);
  out.set("size", "1024x1024"); out.set("quality", "medium");
  // Only gpt-image-1/1.5 accept high input fidelity; newer models keep the face on their own and reject the parameter.
  if (/^gpt-image-1(\.5)?(-\d|$)/.test(model)) out.set("input_fidelity", "high");
  let upstream: Response;
  try {
    upstream = await ctx.fetch("https://api.openai.com/v1/images/edits", {
      method: "POST", body: out, signal: AbortSignal.timeout(90_000), headers: { Authorization: `Bearer ${ctx.env.previewKey!}` },
    });
  } catch { throw new HttpError(504, "provider_timeout"); }
  if (!upstream.ok) throw await providerError("openai", upstream);
  let data: { data?: Array<{ b64_json?: string }> };
  try { data = await upstream.json(); } catch { throw new HttpError(502, "provider_failed"); }
  const b64 = data.data?.[0]?.b64_json;
  if (!b64) throw new HttpError(502, "no_image");
  return new Response(fromBase64(b64) as unknown as BodyInit, { status: 200, headers: { "content-type": "image/png", "cache-control": "no-store" } });
}

/** Preview proxy: Gemini by default when only a key is set, or any compatible HTTP service. Stores nothing. */
async function preview(req: Request, kioskId: string, ctx: Ctx) {
  const provider = ctx.env.previewProvider ?? (ctx.env.previewUrl ? "http" : ctx.env.previewKey ? "gemini" : undefined);
  if (!provider || (provider === "http" && !ctx.env.previewUrl) || ((provider === "gemini" || provider === "openai") && !ctx.env.previewKey)) throw new HttpError(501, "preview_not_configured");
  const form = await readForm(req);
  const bytes = await fileBytes(form, "photo");
  const type = sniffImage(bytes);
  if (!type) throw new HttpError(415, "unsupported_type");
  const styleId = str(form.get("styleId"), 36);
  if (!UUID.test(styleId)) throw new HttpError(400, "invalid_styleId");
  const colorHex = str(form.get("colorHex"), 7);
  if (!HEX.test(colorHex)) throw new HttpError(400, "invalid_colorHex");
  const colorName = cleanColorName(form.get("colorName"));
  const styleName = await ctx.store.styleName(styleId);
  if (!styleName) throw new HttpError(404, "unknown_style");
  // Hard daily ceiling per kiosk: the in-memory limiter above is per instance, this one is shared and bounds the bill.
  const outcome = (code: string) => ctx.store.recordPreview(kioskId, code).catch((e) => console.error("outcome not recorded", (e as Error).message));
  if (!(await ctx.store.usePreview(kioskId, num((await ctx.store.settings()).preview_daily_cap, 300)))) { await outcome("daily_limit"); throw new HttpError(429, "daily_limit"); }
  try {
    const res = await generate(ctx, provider, { bytes, type, styleName, styleId, colorHex, colorName });
    await outcome("ok");
    return res;
  } catch (e) {
    await outcome(e instanceof HttpError && /^[a-z_]{1,40}$/.test(e.message) ? e.message : "server_error");
    throw e;
  }
}

async function generate(ctx: Ctx, provider: "gemini" | "openai" | "http", p: { bytes: Uint8Array; type: string; styleName: string; styleId: string; colorHex: string; colorName?: string }): Promise<Response> {
  const { bytes, type, styleName, styleId, colorHex, colorName } = p;
  if (provider === "gemini") return gemini(ctx, bytes, type, styleName, colorHex, colorName);
  if (provider === "openai") return openai(ctx, bytes, type, styleName, colorHex, colorName);

  const out = new FormData();
  out.set("photo", new Blob([bytes as unknown as BlobPart], { type }), "photo");
  out.set("style", styleName); out.set("styleId", styleId); out.set("colorHex", colorHex); if (colorName) out.set("colorName", colorName);
  let upstream: Response;
  try {
    upstream = await ctx.fetch(ctx.env.previewUrl!, {
      method: "POST", body: out, signal: AbortSignal.timeout(25_000),
      headers: ctx.env.previewKey ? { Authorization: `Bearer ${ctx.env.previewKey}` } : {},
    });
  } catch { throw new HttpError(504, "provider_timeout"); }
  const ct = upstream.headers.get("content-type") ?? "";
  if (!upstream.ok || !ct.startsWith("image/")) throw new HttpError(502, "provider_failed");
  return new Response(await upstream.arrayBuffer(), { status: 200, headers: { "content-type": ct, "cache-control": "no-store" } });
}

const sweepAt = new WeakMap<Ctx, number>();
/** Deletes expired phone-link files and rows, then old heartbeats. Files first: if storage fails the rows survive and the next run retries. */
async function runCleanup(ctx: Ctx): Promise<number> {
  const keys = await ctx.store.expiredShareKeys();
  if (keys.length) { await ctx.blobs.remove(keys); await ctx.store.forgetShares(keys); }
  await ctx.store.purgeOldHeartbeats();
  return keys.length;
}
/** Best effort, at most once a minute per instance. Never throws and never delays the caller. */
function sweep(ctx: Ctx) {
  const t = ctx.now().getTime();
  if (t - (sweepAt.get(ctx) ?? 0) < 60_000) return;
  sweepAt.set(ctx, t);
  runCleanup(ctx).catch((e) => console.error("sweep error", (e as Error).message));
}

/** Called every minute (pg_cron or a scheduler) with the service-role key. Deletes expired rows and their files. */
export async function handleCleanup(req: Request, ctx: Ctx): Promise<Response> {
  const auth = req.headers.get("authorization") ?? "";
  const key = ctx.env.serviceRoleKey;
  if (!key || req.method !== "POST" || !(await timingSafe(auth, `Bearer ${key}`))) return json({ error: "unauthorized" }, 401);
  try {
    return json({ removed: await runCleanup(ctx) });
  } catch (e) {
    console.error("cleanup error", (e as Error).message);
    return json({ error: "server_error" }, 500);
  }
}
async function timingSafe(a: string, b: string) { return (await sha256Hex(a)) === (await sha256Hex(b)); }
