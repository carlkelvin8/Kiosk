// Kiosk API. Deployed with verify_jwt = false: kiosks authenticate with x-kiosk-id + x-kiosk-secret.
import { handleKiosk } from "../_shared/handlers.ts";
import { buildCtx } from "../_shared/runtime.ts";

declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Response | Promise<Response>): void };
const ctx = buildCtx((k) => Deno.env.get(k));
Deno.serve((req) => handleKiosk(req, ctx));
