# Decisions

Defaults chosen where the brief was ambiguous. Change freely.

1. **Design source**: `docs/design/screen-*.html` are the decoded, font-stripped markup of the "Hairapp AI Kiosk - Draft Design" canvas (welcome, privacy, scan, gallery, result, admin). Dark/light token values are copied from it.
2. **Fluid sizing**: kiosk sets `html { font-size: min(100vw/72, 100vh/128) }`, so `1rem = 10px` at the 720x1280 reference and everything scales to 1080x1920. Shared components size themselves with `calc(N * var(--u))`, where `--u` is one design pixel. Kiosk: `--u: 0.1rem`. Admin: `--u: 0.04rem` (its toggle is about 41px).
3. **Shared UI** lives in `packages/ui` (`@hairapp/ui`, source-only TS consumed by Vite) so kiosk and admin share tokens, theme and components.
4. **Fonts** come from `@fontsource` packages (bundled, work offline on the kiosk), not a CDN.
5. **Theme order**: `?theme=` URL param (kiosk only) > localStorage `hairappTheme` > dark.
6. **Defaults assumed, not confirmed**: preview provider = mock behind the swappable interface; panel 1080x1920 with front camera; printer = browser print.
7. **Face check**: brightness and motion are real checks on a 64x64 canvas sample. Face detection uses the Shape Detection API when the browser has it, else a centre-vs-edge contrast heuristic. This is a stand-in for a proper detector, and `FaceCheck` is the swap point. The capture button also unlocks after 6s if checks never pass, so a bad detector can't lock the kiosk.
8. **`?detector=mock`** only works in dev builds (e2e use).
9. **Phase 2 share and print**: To phone uses a mock that returns a local blob URL for the QR. Phase 3 replaces it with POST /api/share. Print calls `window.print()` on a hidden print sheet through a `Printer` interface.
10. **Idle**: 60s total. On scan, styles and result screens a 10s "Still there?" prompt shows first. On privacy it resets with no prompt. The language also resets to EN on wipe.
11. **Photo mirroring**: the captured photo is mirrored to match the preview the customer saw.
12. **Supabase replaces NestJS, Prisma and self-hosted Postgres** (your call). Cloud project. Database, Auth, Storage and Edge Functions come from one service.
13. **Admin auth is Supabase Auth**, not a custom JWT in an httpOnly cookie. supabase-js keeps the session in browser storage. This is a deviation from the brief. Row Level Security enforces `admin` vs `viewer` on the server.
14. **Kiosk auth** uses a per-kiosk secret in headers (`x-kiosk-id`, `x-kiosk-secret`); the heartbeat path has no `:id` because the id is in the header.
15. **Phone link** is a Storage signed URL (15 min default, capped at 60), not a `/r/:token` route. The `shared_results` table exists so a one-minute job can delete expired rows and files.
16. **Rate limiting** is in-memory per function instance (best effort). Helmet does not apply to Edge Functions; security headers for the static kiosk/admin hosting come in Phase 5.
17. **Sample data** is flagged `is_sample`; the dashboard shows "Sample data" while any exist and can clear them with `clear_sample_data()`. Pairing a kiosk never converts a sample row, it consumes a real one.
18. **Session events are best-effort**: if the network is down at wipe time the event is dropped, never queued with any customer content.
19. **Hosting** is now Supabase (database and functions) plus static hosting for the two apps. Docker Compose in Phase 5 will only serve the static apps (no Postgres container).
20. **Not yet verified against a live Supabase project**: no project credentials were available. Logic is covered by tests and the SQL by a local Postgres run.
21. **Admin runs on a demo backend without credentials**: `DemoAdminApi` implements the same interface as the Supabase one, so the dashboard, tests and design review work with no server.
22. **Fleet status** is derived at read time from `last_seen_at` (online under 150 s (kiosks beat every 60 s), offline otherwise, updating when the kiosk reports it), in SQL (`fleet()`) and mirrored in `deriveStatus` for the detail page. Overview refreshes every 15 s.
23. **Creating or deleting dashboard users** goes through the `admin` Edge Function because it needs the service-role key. New users get a temporary password you share privately (12+ characters); there is no email invite, so no SMTP setup is needed.
24. **Retired kiosks** are hidden from the fleet and Overview; the Kiosks page can show them.
25. **Hairstyle ordering** inside a category is by `sort_order`; the admin has no drag-to-reorder yet.

26. **Gemini for the AI preview.** The `kiosk` function calls Gemini (`gemini-2.5-flash-image`, via `PREVIEW_MODEL`) server-side with a prompt that changes only hair style and color. Not yet exercised against the live API (unit tests use a fake fetch). Consent copy now discloses that the photo goes to an AI service. Use a billing-enabled project to avoid free-tier data use.
27. **Backend review fixes.** Pairing codes are readable by admins only (RPC), generated from a CSPRNG; needs_attention ignores retired kiosks; a failed share insert deletes its uploaded file; a session whose style was deleted is kept with a null style. Known gaps: pairing codes do not expire, rate limiting trusts the first x-forwarded-for, and a failed storage delete during cleanup can leave an expired file (a bucket sweep is still to do).
28. **Offline and deploy.** `apps/kiosk/public/sw.js` caches the shell and built assets (same-origin GET only, never API calls or photos); navigations are network-first. Registered in production builds only. Verified offline reload with Playwright. Staff PIN locks for 30s after 5 wrong tries (a casual gate; the pairing code is the real secret). Docker/compose serve the static apps through nginx; the image build was not run because the Docker daemon was not running here.
29. **Live project setup (Dec 2026).** Schema, seed, style filters and service_role grants were applied through the Supabase SQL editor; `kiosk`, `admin` and `cleanup` were deployed from esbuild bundles pasted into the dashboard editor (template literals lowered, supabase-js as `npm:`), with JWT verification turned off for `kiosk` and `admin`. The deployed `cleanup` is an inlined equivalent of `functions/cleanup`. Redeploy from source with the CLI when convenient. Still open: PREVIEW secrets, first admin user, pg_cron schedule for cleanup.
30. **Review hardening.** Previews are capped per kiosk per day (`preview_daily_cap`, default 300, shared in the database) and wait 700 ms after the last tap. Commands ride on the 60 s heartbeat and stay pending until acknowledged. Session events carry an id and queue offline. Heartbeats also sweep expired phone-link files, so customer images are removed even if the scheduler is not set up. Printer and paper state is reported by staff from the staff panel because a browser cannot see the printer.
