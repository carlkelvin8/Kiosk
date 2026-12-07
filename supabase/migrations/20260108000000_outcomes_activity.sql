-- Preview results per kiosk (success and why it failed), and an activity log of dashboard changes.

create table public.preview_outcomes (
  day      date not null default current_date,
  kiosk_id uuid not null, -- no foreign key: history survives a deleted kiosk
  outcome  text not null check (outcome ~ '^[a-z_]{1,40}$'),
  n        integer not null default 0,
  primary key (day, kiosk_id, outcome)
);
alter table public.preview_outcomes enable row level security;
revoke all on public.preview_outcomes from anon, authenticated;
grant all on public.preview_outcomes to service_role;
grant select on public.preview_outcomes to authenticated;
create policy preview_outcomes_read on public.preview_outcomes for select to authenticated using (public.is_staff());

create function public.record_preview_outcome(p_kiosk uuid, p_outcome text) returns void
language sql security definer set search_path = public as $$
  insert into public.preview_outcomes (kiosk_id, outcome, n) values (p_kiosk, p_outcome, 1)
  on conflict (day, kiosk_id, outcome) do update set n = public.preview_outcomes.n + 1
$$;
revoke all on function public.record_preview_outcome(uuid, text) from public, anon, authenticated;
grant execute on function public.record_preview_outcome(uuid, text) to service_role;

create table public.activity_log (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  actor  text not null,
  action text not null,
  target text not null,
  label  text not null default ''
);
alter table public.activity_log enable row level security;
revoke all on public.activity_log from anon, authenticated;
grant all on public.activity_log to service_role;
grant select on public.activity_log to authenticated;
create policy activity_read on public.activity_log for select to authenticated using (public.is_admin());

-- Only changes made by a signed-in dashboard user are logged (not kiosk heartbeats). User accounts are always logged.
create function public.log_activity() returns trigger language plpgsql security definer set search_path = public as $$
declare who text; j jsonb;
begin
  if tg_op = 'UPDATE' and to_jsonb(new) = to_jsonb(old) then return new; end if;
  select email into who from public.admins where id = auth.uid();
  if who is null and tg_table_name <> 'admins' then return coalesce(new, old); end if;
  j := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  insert into public.activity_log (actor, action, target, label) values (
    coalesce(who, 'Server'), lower(tg_op), tg_table_name,
    left(case tg_table_name
      when 'settings' then (j->>'key') || ' = ' || (j->>'value')
      when 'admins' then (j->>'email') || ' (' || (j->>'role') || ')'
      when 'ai_reloads' then '$' || (j->>'amount_usd')
      else coalesce(j->>'name', '') end, 200));
  return coalesce(new, old);
end $$;
revoke all on function public.log_activity() from public, anon, authenticated;
create trigger log_kiosks     after insert or delete or update of name, site, retired on public.kiosks for each row execute function public.log_activity();
create trigger log_styles     after insert or update or delete on public.hair_styles for each row execute function public.log_activity();
create trigger log_settings   after insert or update or delete on public.settings    for each row execute function public.log_activity();
create trigger log_admins     after insert or update or delete on public.admins      for each row execute function public.log_activity();
create trigger log_ai_reloads after insert or delete on public.ai_reloads            for each row execute function public.log_activity();
