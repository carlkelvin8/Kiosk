import { createClient } from "@supabase/supabase-js";
import { SupabaseBlobs, SupabaseStore } from "./supabase-store.ts";
import type { Ctx } from "./types.ts";

/** Builds the real context from Edge Function environment variables (Deno.env). */
export function buildCtx(get: (k: string) => string | undefined): Ctx {
  const url = get("SUPABASE_URL")!; const key = get("SUPABASE_SERVICE_ROLE_KEY")!;
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return {
    store: new SupabaseStore(db), blobs: new SupabaseBlobs(db), now: () => new Date(), fetch: (...a) => fetch(...a),
    env: {
      allowedOrigins: (get("ALLOWED_ORIGINS") ?? "").split(",").map((s) => s.trim()).filter(Boolean),
      previewProvider: (get("PREVIEW_PROVIDER") as "gemini" | "openai" | "http" | undefined) || undefined,
      previewUrl: get("PREVIEW_PROVIDER_URL") || undefined, previewKey: get("PREVIEW_PROVIDER_KEY") || undefined, previewModel: get("PREVIEW_MODEL") || undefined, openEnroll: get("OPEN_ENROLL") === "true", serviceRoleKey: key,
    },
  };
}
