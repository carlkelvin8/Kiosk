import { HttpError, corsHeaders, json, readJson, str } from "./http.ts";
import type { Env } from "./types.ts";

export interface AdminStore {
  userFromToken(token: string): Promise<{ id: string } | null>;
  roleOf(userId: string): Promise<"admin" | "viewer" | "developer" | null>;
  createUser(email: string, password: string): Promise<{ id: string } | { error: string }>;
  addAdmin(id: string, email: string, role: "admin" | "viewer"): Promise<void>;
  deleteUser(id: string): Promise<void>;
  adminCount(): Promise<number>;
}
export interface AdminCtx { store: AdminStore; env: Env }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Creating and deleting dashboard users needs the service role, so it cannot run in the browser. Admins only. */
export async function handleAdmin(req: Request, ctx: AdminCtx): Promise<Response> {
  const cors = corsHeaders(req, { ...ctx.env });
  cors["Access-Control-Allow-Headers"] = "authorization, content-type, apikey, x-client-info";
  try {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (req.method !== "POST") throw new HttpError(405, "method_not_allowed");
    const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    const user = token ? await ctx.store.userFromToken(token) : null;
    if (!user) throw new HttpError(401, "unauthorized");
    const myRole = await ctx.store.roleOf(user.id);
    if (myRole !== "admin" && myRole !== "developer") throw new HttpError(403, "forbidden");

    const b = await readJson(req);
    if (b.action === "create") {
      const email = str(b.email, 254).trim().toLowerCase();
      const password = str(b.password, 72);
      const role = b.role === "admin" || b.role === "viewer" ? b.role : null;
      if (!EMAIL.test(email) || password.length < 12 || !role) throw new HttpError(400, "invalid_input");
      const r = await ctx.store.createUser(email, password);
      if ("error" in r) throw new HttpError(409, "user_exists");
      try { await ctx.store.addAdmin(r.id, email, role); }
      catch (e) { await ctx.store.deleteUser(r.id).catch(() => {}); throw e; } // no orphan login without a role
      return json({ id: r.id, email, role }, 201, cors);
    }
    if (b.action === "delete") {
      const id = str(b.id, 36);
      if (id === user.id) throw new HttpError(400, "cannot_delete_self");
      const target = await ctx.store.roleOf(id);
      if (target === "developer" && myRole !== "developer") throw new HttpError(403, "forbidden"); // clients cannot remove the developer
      if (target === "admin" && (await ctx.store.adminCount()) <= 1) throw new HttpError(400, "last_admin");
      await ctx.store.deleteUser(id);
      return json({ ok: true }, 200, cors);
    }
    throw new HttpError(400, "invalid_action");
  } catch (e) {
    const err = e instanceof HttpError ? e : new HttpError(500, "server_error");
    if (!(e instanceof HttpError)) console.error("admin api error", (e as Error)?.message);
    return json({ error: err.code }, err.status, cors);
  }
}
