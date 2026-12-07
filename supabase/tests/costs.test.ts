import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleCosts, resetCostsCache, type CostsEnv } from "../functions/ai-costs/handler.ts";

const ORIGIN = "https://admin.example.com";
const env: CostsEnv = { adminKey: "test-admin-key", supabaseUrl: "http://db.test", anonKey: "anon", allowedOrigins: [ORIGIN] };
const call = (headers: Record<string, string> = { authorization: "Bearer staff" }, method = "POST") =>
  new Request("http://fn.test/ai-costs", { method, headers: { origin: ORIGIN, ...headers } });
const day = (d: string) => Date.parse(`${d}T00:00:00Z`) / 1000;
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function fake(costs: (url: string) => Response, staff = true) {
  return vi.fn(async (input: RequestInfo | URL) => (String(input).includes("/rpc/is_staff") ? reply(staff) : costs(String(input))));
}
beforeEach(resetCostsCache);

describe("ai-costs", () => {
  it("sums each day across pages, caches, and never returns the key", async () => {
    const f = fake((url) => url.includes("page=p2")
      ? reply({ data: [{ start_time: day("2026-12-07"), results: [{ amount: { value: "0.30" } }] }], has_more: false })
      : reply({ data: [{ start_time: day("2026-12-07"), results: [{ amount: { value: 1.5 } }] }, { start_time: day("2026-12-06"), results: [] }], has_more: true, next_page: "p2" }));
    const res = await handleCosts(call(), env, f);
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(text).not.toContain("test-admin-key");
    const body = JSON.parse(text);
    expect(body.configured).toBe(true);
    expect(body.days).toHaveLength(1);
    expect(body.days[0].day).toBe("2026-12-07");
    expect(body.days[0].costUsd).toBeCloseTo(1.8);
    await handleCosts(call(), env, f);
    expect(f.mock.calls.filter(([u]) => String(u).includes("openai.com"))).toHaveLength(2);
  });
  it("only staff may read, and OpenAI is not contacted for anyone else", async () => {
    const f = fake(() => reply({ data: [] }), false);
    expect((await handleCosts(call({}), env, f)).status).toBe(401);
    expect((await handleCosts(call(), env, f)).status).toBe(403);
    expect(f.mock.calls.some(([u]) => String(u).includes("openai.com"))).toBe(false);
  });
  it("says when no key is set, and hides OpenAI's error details", async () => {
    const f = fake(() => reply({ error: { message: "secret detail" } }, 401));
    expect(await (await handleCosts(call(), { ...env, adminKey: undefined }, f)).json()).toEqual({ configured: false });
    const res = await handleCosts(call(), env, f);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "openai_key_rejected" });
  });
  it("answers preflight without a session", async () => {
    const res = await handleCosts(call({}, "OPTIONS"), env, fake(() => reply({})));
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-headers")).toContain("authorization");
  });
});
