// Actual OpenAI spend per day for the dashboard's Usage page.
// Self-contained (no imports) so it can also be pasted into the Supabase dashboard editor.
// OPENAI_ADMIN_KEY never leaves this function: the browser only receives days and amounts.

export interface CostsEnv { adminKey?: string; supabaseUrl: string; anonKey: string; allowedOrigins: string[] }
export interface CostDay { day: string; costUsd: number }

const CACHE_MS = 5 * 60_000;
const DAYS_BACK = 179;
let cache: { at: number; days: CostDay[]; from: string } | null = null;
export const resetCostsCache = () => { cache = null; };

export async function handleCosts(req: Request, env: CostsEnv, fetcher: typeof fetch = fetch, now = Date.now()): Promise<Response> {
  const origin = req.headers.get("origin");
  const cors: Record<string, string> = origin && env.allowedOrigins.includes(origin)
    ? { "Access-Control-Allow-Origin": origin, Vary: "Origin", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Max-Age": "600" }
    : { Vary: "Origin" };
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply({ error: "method_not_allowed" }, 405);
  const authorization = req.headers.get("authorization");
  if (!authorization) return reply({ error: "unauthorized" }, 401);
  try {
    // The database decides who is staff, using the caller's own session.
    const staff = await fetcher(`${env.supabaseUrl}/rest/v1/rpc/is_staff`, { method: "POST", headers: { apikey: env.anonKey, authorization, "content-type": "application/json" }, body: "{}" });
    if (!staff.ok || (await staff.json()) !== true) return reply({ error: "forbidden" }, 403);
    if (!env.adminKey) return reply({ configured: false });

    if (!cache || now - cache.at > CACHE_MS) {
      const start = Math.floor(now / 86_400_000 - DAYS_BACK) * 86_400;
      const totals = new Map<string, number>();
      let page = "";
      for (let i = 0; i < 10; i++) {
        const res = await fetcher(`https://api.openai.com/v1/organization/costs?start_time=${start}&bucket_width=1d&limit=180${page ? `&page=${encodeURIComponent(page)}` : ""}`, { headers: { authorization: `Bearer ${env.adminKey}` } });
        // Never forward OpenAI's response body: it can name the key or the organization.
        if (!res.ok) return reply({ error: res.status === 401 || res.status === 403 ? "openai_key_rejected" : "openai_unavailable" }, 502);
        const body = (await res.json()) as { data?: Array<{ start_time: number; results?: Array<{ amount?: { value?: number | string } }> }>; has_more?: boolean; next_page?: string | null };
        for (const bucket of body.data ?? []) {
          const day = new Date(bucket.start_time * 1000).toISOString().slice(0, 10);
          const sum = (bucket.results ?? []).reduce((a, r) => a + (Number(r.amount?.value) || 0), 0);
          if (sum) totals.set(day, (totals.get(day) ?? 0) + sum);
        }
        if (!body.has_more || !body.next_page) break;
        page = body.next_page;
      }
      cache = { at: now, from: new Date(start * 1000).toISOString().slice(0, 10), days: [...totals].map(([day, costUsd]) => ({ day, costUsd })) };
    }
    return reply({ configured: true, from: cache.from, days: cache.days });
  } catch {
    return reply({ error: "server_error" }, 500);
  }
}
