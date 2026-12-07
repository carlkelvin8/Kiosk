# Hairapp AI

Walk-up hairstyle preview kiosk, an admin dashboard, and a Supabase backend.

| Path | What |
| --- | --- |
| `apps/kiosk` | Customer kiosk (React + Vite, portrait 720x1280, scales to 1080x1920). Works offline via a service worker. |
| `apps/admin` | Staff dashboard: fleet, hairstyles, sessions, settings. |
| `packages/ui` | Design tokens, theme (dark default, light option) and shared components. |
| `supabase` | Migrations, seed, Edge Functions (`kiosk`, `admin`, `cleanup`) and their tests. |

## Quick start (no backend needed)

```bash
pnpm install
pnpm dev:kiosk   # demo mode with a mock preview
pnpm dev:admin   # demo mode with sample data
```

Both apps fall back to demo mode when `VITE_SUPABASE_URL` is not set. Add `?theme=light` to the kiosk URL for the light theme.

## Real setup

1. Create a Supabase project and follow [supabase/README.md](supabase/README.md): migrations, seed, deploy functions, create the first admin, schedule cleanup.
2. Set the AI key as a secret, never in the repo: `supabase secrets set PREVIEW_PROVIDER=gemini PREVIEW_PROVIDER_KEY=...` (or `PREVIEW_PROVIDER=openai` with an OpenAI key; it uses `gpt-image-2.5-sunburst` image edits by default; `PREVIEW_MODEL` can name another `gpt-image-*` model)
3. Copy `.env.example` to `.env` and fill in the `VITE_*` values (`VITE_PREVIEW=http` turns on the real preview).
4. In the admin, add a kiosk to get a one-time pairing code. On the kiosk, hold the logo for 5 seconds, enter the staff PIN (`VITE_STAFF_PIN`), then enter the code.

## Running costs and limits

- **AI previews cost money.** Each preview is one Gemini image call (about $0.04). The kiosk waits 700 ms after the last tap before asking, and each kiosk is capped per day (Admin, Settings, "AI previews per kiosk per day", default 300). The Gemini key needs API billing; a Google AI Plus/Pro subscription does not include it.
- **Heartbeats** run every 60 s per kiosk and carry commands and acknowledgements in one request. A kiosk shows as offline after 150 s of silence.
- **Printer and paper** cannot be read by a browser, so staff set them in the staff panel (hold the logo 5 s, PIN, then the two checkboxes). The dashboard alerts use those flags.
- **Hairstyle photos** in `apps/kiosk/public/styles` are Pexels stock photos (credits in `CREDITS.md`). An image uploaded in Admin, Hairstyles takes priority.
- **Offline**: session events (anonymous) queue on the kiosk and are sent when the network is back; the style catalog is cached.

## Deploy the front-ends

```bash
cp .env.example .env
docker compose up --build   # kiosk on :8080, admin on :8081
```

Or build with `pnpm build` and host `apps/*/dist` on any static host. Serve `sw.js` and `index.html` with `Cache-Control: no-cache` (see `docker/nginx.conf`). The kiosk needs HTTPS (or localhost) for camera access.

## Privacy

Photos stay in memory on the kiosk and are wiped when a session ends or goes idle. The photo is sent to the AI service only to make the preview and is not stored. Sessions are logged anonymously (style, color, printed or sent, no images). Shared results are private Storage files behind short-lived signed links and are deleted on schedule. Details in [DECISIONS.md](DECISIONS.md).

## Checks

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm --filter @hairapp/kiosk e2e   # Playwright happy path
```
