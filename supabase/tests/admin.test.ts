import { describe, expect, it } from "vitest";
import { handleAdmin, type AdminStore } from "../functions/_shared/admin.ts";

const ORIGIN = "https://admin.example.com";
function setup() {
  const roles = new Map<string, "admin" | "viewer" | "developer">([["u-admin", "admin"], ["u-viewer", "viewer"], ["u-other", "admin"], ["u-dev", "developer"]]);
  const tokens = new Map([["tok-admin", "u-admin"], ["tok-viewer", "u-viewer"], ["tok-dev", "u-dev"]]);
  const created: string[] = []; const deleted: string[] = [];
  const store: AdminStore = {
    userFromToken: async (t) => (tokens.has(t) ? { id: tokens.get(t)! } : null),
    roleOf: async (id) => roles.get(id) ?? null,
    createUser: async (email) => (email === "dup@x.test" ? { error: "exists" } : { id: "new-" + created.push(email) }),
    addAdmin: async (id, _e, role) => { roles.set(id, role); },
    deleteUser: async (id) => { deleted.push(id); roles.delete(id); },
    adminCount: async () => [...roles.values()].filter((r) => r === "admin").length,
  };
  const call = (body: unknown, token?: string, method = "POST") =>
    handleAdmin(new Request("https://x/functions/v1/admin", { method, headers: { origin: ORIGIN, ...(token ? { authorization: `Bearer ${token}` } : {}), "content-type": "application/json" }, body: method === "POST" ? JSON.stringify(body) : undefined }), { store, env: { allowedOrigins: [ORIGIN] } });
  return { call, roles, created, deleted };
}
const good = { action: "create", email: "New@Staff.test", password: "a-long-enough-pass", role: "viewer" };

describe("developer account", () => {
  it("a client admin cannot remove the developer; the developer can manage users", async () => {
    const { call, roles } = setup();
    expect((await call({ action: "delete", id: "u-dev" }, "tok-admin")).status).toBe(403);
    expect(roles.get("u-dev")).toBe("developer");
    expect((await call(good, "tok-dev")).status).toBe(201);
    expect((await call({ action: "create", email: "x@y.test", password: "a-long-enough-pass", role: "developer" }, "tok-admin")).status).toBe(400);
  });
});

describe("admin user management", () => {
  it("only signed-in admins may act", async () => {
    const { call } = setup();
    expect((await call(good)).status).toBe(401);
    expect((await call(good, "bad-token")).status).toBe(401);
    expect((await call(good, "tok-viewer")).status).toBe(403);
  });
  it("creates a user, lower-cases the email and records the role", async () => {
    const { call, roles } = setup();
    const r = await call(good, "tok-admin");
    expect(r.status).toBe(201);
    const b = await r.json();
    expect(b).toMatchObject({ email: "new@staff.test", role: "viewer" });
    expect(roles.get(b.id)).toBe("viewer");
    expect(JSON.stringify(b)).not.toContain("a-long-enough-pass");
  });
  it("validates email, password length and role; reports duplicates", async () => {
    const { call } = setup();
    for (const bad of [{ ...good, email: "nope" }, { ...good, password: "short" }, { ...good, role: "root" }]) expect((await call(bad, "tok-admin")).status).toBe(400);
    expect((await call({ ...good, email: "dup@x.test" }, "tok-admin")).status).toBe(409);
  });
  it("cannot delete yourself, can delete others", async () => {
    const { call, deleted } = setup();
    expect(await (await call({ action: "delete", id: "u-admin" }, "tok-admin")).json()).toEqual({ error: "cannot_delete_self" });
    expect((await call({ action: "delete", id: "u-viewer" }, "tok-admin")).status).toBe(200);
    expect(deleted).toEqual(["u-viewer"]);
  });
  it("answers preflight for allowed origins only", async () => {
    const { call } = setup();
    const ok = await call(undefined, undefined, "OPTIONS");
    expect(ok.status).toBe(204); expect(ok.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(ok.headers.get("access-control-allow-headers")).toContain("authorization");
  });
  it("rejects unknown actions", async () => {
    const { call } = setup();
    expect((await call({ action: "drop-tables" }, "tok-admin")).status).toBe(400);
  });
});
