-- Hardening: shared daily preview cap, acknowledged commands, a heartbeat-friendly offline window, an index-friendly daily chart.

-- 1) Per-kiosk daily ceiling on paid preview calls (shared across function instances).
create table public.preview_usage (
  kiosk_id uuid not null references public.kiosks (id) on delete cascade,
  day      date not null default current_date,
  n        integer not null default 0,
  primary key (kiosk_id, day)
);
alter table public.preview_usage enable row level security;
revoke all on public.preview_usage from anon, authenticated;
grant all on public.preview_usage to service_role;

create function public.bump_preview_usage(p_kiosk uuid, p_cap int) returns boolean
language plpgsql security definer set search_path = public as $$
declare used int;
begin
  insert into public.preview_usage (kiosk_id, day, n) values (p_kiosk, current_date, 1)
  on conflict (kiosk_id, day) do update set n = public.preview_usage.n + 1 where public.preview_usage.n < p_cap
  returning n into used;
  return used is not null;
end $$;
revoke all on function public.bump_preview_usage(uuid, int) from public, anon, authenticated;
grant execute on function public.bump_preview_usage(uuid, int) to service_role;

insert into public.settings (key, value) values ('preview_daily_cap', '300') on conflict do nothing;

-- 2) Commands stay pending until the kiosk acknowledges them.
alter table public.kiosk_commands add column if not exists acked_at timestamptz;
update public.kiosk_commands set acked_at = delivered_at where delivered_at is not null and acked_at is null;
drop index if exists public.kiosk_commands_pending;
create index kiosk_commands_pending on public.kiosk_commands (kiosk_id) where acked_at is null;

-- 3) Heartbeats are now every 60s, so "offline" starts after 150s (was 90s with 30s heartbeats).
create or replace function public.fleet() returns table (
  id uuid, name text, site text, status text, last_seen_at timestamptz, version text,
  printer_ok boolean, paper_low boolean, retired boolean
) language sql stable security definer set search_path = public as $$
  select k.id, k.name, k.site,
    case when k.retired then 'retired'
         when k.last_seen_at is null or k.last_seen_at < now() - interval '150 seconds' then 'offline'
         when k.reported_status = 'updating' then 'updating'
         else 'online' end,
    k.last_seen_at, k.version, k.printer_ok, k.paper_low, k.retired
  from public.kiosks k where public.is_staff() order by k.name
$$;

-- 4) Daily chart: filter on the raw timestamp so session_events_started is used instead of a full scan.
create or replace function public.sessions_by_day(days int default 7) returns table (day date, sessions bigint)
language plpgsql stable security definer set search_path = public as $$
declare first_day date;
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  if days < 1 or days > 90 then raise exception 'days must be 1..90' using errcode = '22023'; end if;
  first_day := (now() at time zone public.tz())::date - (days - 1);
  return query
    select d::date, count(e.id)
    from generate_series(first_day, (now() at time zone public.tz())::date, interval '1 day') d
    left join public.session_events e
      on e.started_at >= (first_day::timestamp at time zone public.tz())
     and (e.started_at at time zone public.tz())::date = d::date
    group by d order by d;
end $$;

-- 5) Dead since the cleanup moved into the Edge Function (it also skipped the storage files).
drop function if exists public.delete_expired_shares();
