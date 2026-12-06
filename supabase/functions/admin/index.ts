// Dashboard user management. Verifies the caller's Supabase session and admin role itself.
import { createClient } from "@supabase/supabase-js";
import { handleAdmin } from "../_shared/admin.ts";
import { SupabaseAdminStore } from "../_shared/supabase-store.ts";

declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Response | Promise<Response>): void };
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const ctx = {
  store: new SupabaseAdminStore(db),
  env: { allowedOrigins: (Deno.env.get("ALLOWED_ORIGINS") ?? "").split(",").map((s) => s.trim()).filter(Boolean) },
};
Deno.serve((req) => handleAdmin(req, ctx));
