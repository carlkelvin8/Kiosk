// Scheduled every minute. Deployed with verify_jwt = false; it checks the service-role key itself.
import { handleCleanup } from "../_shared/handlers.ts";
import { buildCtx } from "../_shared/runtime.ts";

declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Response | Promise<Response>): void };
const ctx = buildCtx((k) => Deno.env.get(k));
Deno.serve((req) => handleCleanup(req, ctx));
