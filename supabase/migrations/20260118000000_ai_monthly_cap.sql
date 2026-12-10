-- Monthly AI image allowance, enforced. Each month (Philippine time) the kiosks may make ai_monthly_limit images,
-- plus any reloads an admin adds that month. When it is used up the kiosk API refuses previews until a reload.
alter table public.ai_reloads add column if not exists images integer not null default 0 check (images >= 0 and images <= 100000);
alter table public.ai_reloads alter column amount_usd drop not null;
grant insert (images) on public.ai_reloads to authenticated;

create or replace function public.ai_month_status()
returns table (used integer, monthly_limit integer, reloaded integer, allowance integer)
language plpgsql stable security definer set search_path = public as $$
declare m date := date_trunc('month', now() at time zone public.tz())::date; lim int; u int; r int;
begin
  if auth.role() = 'authenticated' and not public.is_staff() then raise exception 'forbidden'; end if;
  select coalesce(nullif(value, '')::int, 100) into lim from public.settings where key = 'ai_monthly_limit';
  lim := coalesce(lim, 100);
  select coalesce(sum(n), 0) into u from public.ai_usage_daily where day >= m;
  select coalesce(sum(images), 0) into r from public.ai_reloads where (created_at at time zone public.tz())::date >= m;
  return query select u, lim, r, lim + r;
end $$;
revoke all on function public.ai_month_status() from public, anon;
grant execute on function public.ai_month_status() to authenticated, service_role;
