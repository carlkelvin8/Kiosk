-- AI usage and budget, shown on the dashboard's Usage page.
-- preview_usage is a short-lived rate-limit counter (purged after 3 days), so totals are kept here.
-- Spend is an ESTIMATE: generations x the configured price. The real balance lives in the OpenAI dashboard.

create table public.ai_usage_daily (
  day      date primary key,
  n        integer not null default 0,
  cost_usd numeric(12, 4) not null default 0
);
create table public.ai_reloads (
  id         uuid primary key default gen_random_uuid(),
  amount_usd numeric(10, 2) not null check (amount_usd > 0 and amount_usd <= 10000),
  created_at timestamptz not null default now()
);

alter table public.ai_usage_daily enable row level security;
alter table public.ai_reloads enable row level security;
revoke all on public.ai_usage_daily, public.ai_reloads from anon, authenticated;
grant all on public.ai_usage_daily, public.ai_reloads to service_role;
grant select on public.ai_usage_daily, public.ai_reloads to authenticated;
grant insert (amount_usd), delete on public.ai_reloads to authenticated;
create policy ai_usage_read    on public.ai_usage_daily for select to authenticated using (public.is_staff());
create policy ai_reloads_read  on public.ai_reloads     for select to authenticated using (public.is_staff());
create policy ai_reloads_add   on public.ai_reloads     for insert to authenticated with check (public.is_admin());
create policy ai_reloads_undo  on public.ai_reloads     for delete to authenticated using (public.is_admin());

insert into public.settings (key, value) values ('ai_cost_per_image_usd', '0.07') on conflict do nothing;

-- Every request counted against the daily cap is added to the permanent totals, at today's price.
create function public.record_ai_usage() returns trigger language plpgsql security definer set search_path = public as $$
declare added int; price numeric;
begin
  added := new.n - case when tg_op = 'UPDATE' then old.n else 0 end;
  if added <= 0 then return new; end if;
  select value::numeric into price from public.settings where key = 'ai_cost_per_image_usd';
  insert into public.ai_usage_daily (day, n, cost_usd) values (new.day, added, added * coalesce(price, 0))
  on conflict (day) do update set n = ai_usage_daily.n + excluded.n, cost_usd = ai_usage_daily.cost_usd + excluded.cost_usd;
  return new;
end $$;
revoke all on function public.record_ai_usage() from public, anon, authenticated;
create trigger preview_usage_record after insert or update of n on public.preview_usage
  for each row execute function public.record_ai_usage();

-- Keep what the short-lived counter still holds.
insert into public.ai_usage_daily (day, n, cost_usd)
select day, sum(n), sum(n) * 0.07 from public.preview_usage group by day
on conflict (day) do nothing;
