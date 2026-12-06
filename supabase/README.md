# Supabase backend

Replaces the NestJS + Prisma + Postgres API from the original brief. One Supabase project provides the database, dashboard login, private file storage and the kiosk API (Edge Functions).

| Need | Where |
| --- | --- |
| Tables, access rules, dashboard RPCs | `migrations/20260101000000_init.sql` |
| Demo data (18 styles, 15 kiosks, ~7 days of sessions) | `seed.sql` |
| Kiosk API (`pair`, `catalog`, `heartbeat`, `sessions`, `commands`, `share`, `preview`) | `functions/kiosk` |
| Expired share cleanup | `functions/cleanup` |
| Dashboard login | Supabase Auth plus the `admins` table (roles `admin`, `viewer`) |

## Set up a cloud project

```bash
# 1. Create a project at supabase.com, then link it (asks for the project ref and DB password)
supabase link --project-ref YOUR_REF

# 2. Create tables and rules, plus demo data
supabase db push --include-seed

# 3. Secrets for the Edge Functions (copy .env.example to .env and fill it in first)
supabase secrets set --env-file .env

# 4. Deploy
supabase functions deploy kiosk cleanup

# 5. First admin (needs SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAIL, ADMIN_PASSWORD in the environment)
node supabase/scripts/create-admin.mjs
```

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are supplied to Edge Functions automatically. The service-role key bypasses every access rule: keep it out of any `VITE_` variable and out of git.

### Schedule the cleanup (once, in the SQL editor)

Deletes expired phone links and their files every minute. Replace the two placeholders.

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;
select vault.create_secret('https://YOUR_REF.supabase.co/functions/v1/cleanup', 'cleanup_url');
select vault.create_secret('YOUR_SERVICE_ROLE_KEY', 'service_role_key');
select cron.schedule('cleanup-shares', '* * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'cleanup_url'),
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')));
$$);
```

Share links are Storage signed URLs, so they stop working at expiry even if this job is late. The job removes the files and rows.

### Point a kiosk at it

Create `apps/kiosk/.env.local`:

```
VITE_SUPABASE_URL=https://YOUR_REF.supabase.co
VITE_STAFF_PIN=choose-a-pin
VITE_PREVIEW=mock        # or "http" once PREVIEW_PROVIDER_URL is set
```

In the dashboard add a kiosk to get a pairing code. On the kiosk, hold the logo on the Welcome screen for 5 seconds, enter the staff PIN, then the code. The code works once.

## How kiosks authenticate

Kiosks have no Supabase user. Pairing exchanges the one-time code for a random secret; only its SHA-256 hash is stored. Every later request sends `x-kiosk-id` and `x-kiosk-secret`. A wrong secret, an unknown kiosk and a retired kiosk all return the same `401`. The functions run with `verify_jwt = false` for that reason.

## What is and is not stored

Stored: kiosk records, hairstyle catalog, anonymous session events (kiosk, times, style, color, printed, sent), heartbeats (7 days), temporary share links.
Never stored: camera frames, the captured photo, the AI preview (except the optional phone link, deleted at expiry, 15 minutes by default, 60 at most), names, emails or any personal data. The session endpoint only accepts the fields above.

## Tests

```bash
pnpm --filter @hairapp/supabase test
```

Covers pairing, authentication, validation, CORS, rate limiting, share expiry and cleanup against an in-memory store. The SQL was run against a scratch Postgres 14 with stubbed `auth`/`storage` schemas (RPC results, access rules, seed). It has not been run against a live Supabase project.
