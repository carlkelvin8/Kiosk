-- Hairapp AI: schema, access rules, admin RPCs, storage bucket.
-- Customer photos are never stored here. Only anonymous session events and temporary share links.

create table public.admins (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  role       text not null default 'viewer' check (role in ('admin', 'viewer')),
  created_at timestamptz not null default now()
);

create function public.gen_pairing_code() returns text language plpgsql volatile as $$
declare chars constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; out text := ''; i int;
begin
  for i in 1..8 loop out := out || substr(chars, 1 + (get_byte(uuid_send(gen_random_uuid()), 0) % length(chars)), 1); end loop;
  return out;
end $$;

create table public.kiosks (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (length(name) between 1 and 80),
  site            text not null default '' check (length(site) <= 120),
  pairing_code    text unique default public.gen_pairing_code(),  -- one-time; cleared when paired
  secret_hash     text,                                           -- sha-256 of the kiosk secret; never exposed
  version         text,
  reported_status text not null default 'offline' check (reported_status in ('online', 'updating', 'offline')),
  printer_ok      boolean not null default true,
  paper_low       boolean not null default false,
  retired         boolean not null default false,
  is_sample       boolean not null default false,                 -- demo rows from seed.sql
  last_seen_at    timestamptz,
  created_at      timestamptz not null default now()
);

create table public.heartbeats (
  id        bigint generated always as identity primary key,
  kiosk_id  uuid not null references public.kiosks (id) on delete cascade,
  at        timestamptz not null default now(),
  version   text,
  status    text not null,
  uptime_s  integer not null check (uptime_s >= 0)
);
create index heartbeats_kiosk_at on public.heartbeats (kiosk_id, at desc);

create table public.kiosk_commands (
  id           uuid primary key default gen_random_uuid(),
  kiosk_id     uuid not null references public.kiosks (id) on delete cascade,
  type         text not null check (type in ('restart', 'reload', 'update')),
  created_at   timestamptz not null default now(),
  delivered_at timestamptz
);
create index kiosk_commands_pending on public.kiosk_commands (kiosk_id) where delivered_at is null;

create table public.hair_styles (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  name          text not null check (length(name) between 1 and 80),
  category      text not null check (category in ('MEN', 'WOMEN', 'UNISEX')),
  thumbnail_url text,
  enabled       boolean not null default true,
  sort_order    integer not null default 0
);

create table public.kiosk_styles (
  kiosk_id uuid not null references public.kiosks (id) on delete cascade,
  style_id uuid not null references public.hair_styles (id) on delete cascade,
  enabled  boolean not null,
  primary key (kiosk_id, style_id)
);

create table public.session_events (
  id           uuid primary key default gen_random_uuid(),
  kiosk_id     uuid not null references public.kiosks (id) on delete cascade,
  started_at   timestamptz not null,
  ended_at     timestamptz,
  style_id     uuid references public.hair_styles (id) on delete set null,
  color_hex    text check (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  printed      boolean not null default false,
  sent_to_phone boolean not null default false,
  check (ended_at is null or ended_at >= started_at)
);
create index session_events_started on public.session_events (started_at desc);

create table public.shared_results (
  id         uuid primary key default gen_random_uuid(),
  token      text not null unique,
  kiosk_id   uuid not null references public.kiosks (id) on delete cascade,
  object_key text not null,
  expires_at timestamptz not null
);
create index shared_results_expiry on public.shared_results (expires_at);

create table public.settings (key text primary key, value text not null);

create table public.releases (
  id         uuid primary key default gen_random_uuid(),
  version    text not null,
  created_at timestamptz not null default now()
);

insert into public.settings (key, value) values
  ('idle_timeout_s', '60'), ('photo_retention_min', '15'), ('default_language', 'en'),
  ('default_theme', 'dark'), ('timezone', 'Asia/Manila')
on conflict do nothing;

-- Private bucket for the temporary phone-link results. Only the service role touches it.
insert into storage.buckets (id, name, public) values ('results', 'results', false) on conflict do nothing;

-- ---------- access control ----------
create function public.is_staff() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.admins where id = auth.uid()) $$;
create function public.is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.admins where id = auth.uid() and role = 'admin') $$;

alter table public.admins          enable row level security;
alter table public.kiosks          enable row level security;
alter table public.heartbeats      enable row level security;
alter table public.kiosk_commands  enable row level security;
alter table public.hair_styles     enable row level security;
alter table public.kiosk_styles    enable row level security;
alter table public.session_events  enable row level security;
alter table public.shared_results  enable row level security;
alter table public.settings        enable row level security;
alter table public.releases        enable row level security;

-- Nothing is open to anonymous visitors. Kiosks talk to Edge Functions, which use the service role.
revoke all on all tables in schema public from anon, authenticated;

-- kiosks: secret_hash is never readable by dashboard users (column-level grants).
grant select (id, name, site, version, reported_status, printer_ok, paper_low, retired, is_sample, last_seen_at, created_at) on public.kiosks to authenticated;
grant insert (name, site) on public.kiosks to authenticated;
grant update (name, site, retired) on public.kiosks to authenticated;
grant delete on public.kiosks to authenticated;
create policy kiosks_read   on public.kiosks for select to authenticated using (public.is_staff());
create policy kiosks_insert on public.kiosks for insert to authenticated with check (public.is_admin());
create policy kiosks_update on public.kiosks for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy kiosks_delete on public.kiosks for delete to authenticated using (public.is_admin());

grant select on public.admins to authenticated;
grant update (role) on public.admins to authenticated;
grant delete on public.admins to authenticated;
create policy admins_read   on public.admins for select to authenticated using (public.is_admin() or id = auth.uid());
create policy admins_update on public.admins for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy admins_delete on public.admins for delete to authenticated using (public.is_admin() and id <> auth.uid());

grant select on public.heartbeats, public.session_events, public.releases to authenticated;
create policy heartbeats_read on public.heartbeats     for select to authenticated using (public.is_staff());
create policy sessions_read   on public.session_events for select to authenticated using (public.is_staff());
create policy releases_read   on public.releases       for select to authenticated using (public.is_staff());

grant select, insert on public.kiosk_commands to authenticated;
create policy commands_read   on public.kiosk_commands for select to authenticated using (public.is_staff());
create policy commands_insert on public.kiosk_commands for insert to authenticated with check (public.is_admin());

grant select, insert, update, delete on public.hair_styles, public.kiosk_styles to authenticated;
create policy styles_read  on public.hair_styles  for select to authenticated using (public.is_staff());
create policy styles_write on public.hair_styles  for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy kstyles_read  on public.kiosk_styles for select to authenticated using (public.is_staff());
create policy kstyles_write on public.kiosk_styles for all    to authenticated using (public.is_admin()) with check (public.is_admin());

grant select, insert, update on public.settings to authenticated;
create policy settings_read  on public.settings for select to authenticated using (public.is_staff());
create policy settings_write on public.settings for all    to authenticated using (public.is_admin()) with check (public.is_admin());
-- shared_results: no dashboard access at all (service role only).

-- ---------- dashboard RPCs ----------
create function public.tz() returns text language sql stable set search_path = public as
$$ select coalesce((select value from public.settings where key = 'timezone'), 'UTC') $$;

create function public.fleet() returns table (
  id uuid, name text, site text, status text, last_seen_at timestamptz, version text,
  printer_ok boolean, paper_low boolean, retired boolean
) language sql stable security definer set search_path = public as $$
  select k.id, k.name, k.site,
    case when k.retired then 'retired'
         when k.last_seen_at is null or k.last_seen_at < now() - interval '90 seconds' then 'offline'
         when k.reported_status = 'updating' then 'updating'
         else 'online' end,
    k.last_seen_at, k.version, k.printer_ok, k.paper_low, k.retired
  from public.kiosks k where public.is_staff() order by k.name
$$;

create function public.overview_stats() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare day_start timestamptz; r jsonb;
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  day_start := date_trunc('day', now() at time zone public.tz()) at time zone public.tz();
  select jsonb_build_object(
    'kiosks_total',  count(*) filter (where status <> 'retired'),
    'kiosks_online', count(*) filter (where status in ('online', 'updating')),
    'needs_attention', count(*) filter (where status <> 'retired' and (status = 'offline' or paper_low or not printer_ok))
  ) into r from public.fleet();
  return r || jsonb_build_object(
    'sessions_today', (select count(*) from public.session_events where started_at >= day_start),
    'prints_today',   (select count(*) from public.session_events where started_at >= day_start and printed),
    'avg_session_s',  (select coalesce(round(avg(extract(epoch from ended_at - started_at)))::int, 0)
                         from public.session_events where started_at >= day_start and ended_at is not null),
    'is_sample',      exists (select 1 from public.kiosks where is_sample)
  );
end $$;

create function public.sessions_by_day(days int default 7) returns table (day date, sessions bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  if days < 1 or days > 90 then raise exception 'days must be 1..90' using errcode = '22023'; end if;
  return query
    select d::date, count(e.id)
    from generate_series((now() at time zone public.tz())::date - (days - 1), (now() at time zone public.tz())::date, interval '1 day') d
    left join public.session_events e on (e.started_at at time zone public.tz())::date = d::date
    group by d order by d;
end $$;

create function public.popular_styles(n int default 5) returns table (style_id uuid, name text, uses bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select s.id, s.name, count(*) from public.session_events e join public.hair_styles s on s.id = e.style_id
    where e.started_at >= now() - interval '30 days' group by s.id, s.name order by count(*) desc, s.name limit greatest(n, 1);
end $$;

create function public.alerts() returns table (kind text, kiosk_id uuid, kiosk_name text, message text)
language plpgsql stable security definer set search_path = public as $$
declare latest text;
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  select version into latest from public.releases order by created_at desc limit 1;
  return query
    select 'offline', f.id, f.name, 'Offline since ' || to_char(f.last_seen_at at time zone public.tz(), 'Mon DD HH24:MI') from public.fleet() f
      where f.status = 'offline' and f.last_seen_at is not null
    union all select 'printer', f.id, f.name, 'Printer problem' from public.fleet() f where f.status <> 'retired' and not f.printer_ok
    union all select 'paper', f.id, f.name, 'Paper low' from public.fleet() f where f.status <> 'retired' and f.paper_low
    union all select 'update', f.id, f.name, 'New version ' || latest || ' available' from public.fleet() f
      where latest is not null and f.status <> 'retired' and f.version is distinct from latest;
end $$;

create function public.push_release(new_version text) returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if new_version is null or length(new_version) not between 1 and 40 then raise exception 'bad version' using errcode = '22023'; end if;
  insert into public.releases (version) values (new_version);
  insert into public.kiosk_commands (kiosk_id, type) select id, 'update' from public.kiosks where not retired;
  get diagnostics n = row_count;
  return n;
end $$;

create function public.reset_pairing(target uuid) returns text language plpgsql security definer set search_path = public as $$
declare code text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  code := public.gen_pairing_code();
  update public.kiosks set pairing_code = code, secret_hash = null, reported_status = 'offline' where id = target;
  if not found then raise exception 'kiosk not found' using errcode = 'P0002'; end if;
  return code;
end $$;

-- Pairing codes are secrets until used: only admins may read them (viewers could otherwise hijack a kiosk).
create function public.kiosk_pairing_code(target uuid) returns text language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select pairing_code from public.kiosks where id = target);
end $$;
revoke all on function public.kiosk_pairing_code(uuid) from public, anon;
grant execute on function public.kiosk_pairing_code(uuid) to authenticated;

create function public.clear_sample_data() returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.kiosks where is_sample; get diagnostics n = row_count; return n;
end $$;

-- Service-role only: used by the cleanup Edge Function every minute.
create function public.delete_expired_shares() returns setof text language sql security definer set search_path = public as $$
  with gone as (delete from public.shared_results where expires_at <= now() returning object_key),
       old as (delete from public.heartbeats where at < now() - interval '7 days')
  select object_key from gone
$$;
revoke all on function public.delete_expired_shares() from public, anon, authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on function public.gen_pairing_code() to authenticated;
grant execute on function public.fleet(), public.overview_stats(), public.sessions_by_day(int), public.popular_styles(int),
  public.alerts(), public.push_release(text), public.reset_pairing(uuid), public.clear_sample_data(), public.is_staff(), public.is_admin() to authenticated;
