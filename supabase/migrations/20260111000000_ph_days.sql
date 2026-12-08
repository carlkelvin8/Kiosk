-- Count days in Philippine time. AI usage, preview results and the daily cap now start at midnight in Manila
-- (they used the database's UTC date, so the day changed at 8:00 AM).
insert into public.settings (key, value) values ('timezone', 'Asia/Manila')
on conflict (key) do update set value = excluded.value;

alter table public.preview_usage    alter column day set default (now() at time zone public.tz())::date;
alter table public.preview_outcomes alter column day set default (now() at time zone public.tz())::date;

create or replace function public.bump_preview_usage(p_kiosk uuid, p_cap int) returns boolean
language plpgsql security definer set search_path = public as $$
declare used int;
begin
  insert into public.preview_usage (kiosk_id, day, n) values (p_kiosk, (now() at time zone public.tz())::date, 1)
  on conflict (kiosk_id, day) do update set n = public.preview_usage.n + 1 where public.preview_usage.n < p_cap
  returning n into used;
  return used is not null;
end $$;
