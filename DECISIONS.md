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
