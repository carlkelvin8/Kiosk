-- AI credits per branch, reload requests, and a developer role.
-- A branch is a kiosk's "site" (kiosks with no site count as "No branch").
-- Each branch may make ai_monthly_limit AI images a month (Philippine time) plus the reloads the developer approves.
-- The client asks with a reload request; the developer sees it on the Developer page and approves it.

-- ---------- developer role ----------
-- A developer can do everything an admin can, plus approve reloads and change the monthly limit.
-- Only a developer can make, change or remove a developer, and clients do not see developer accounts.
alter table public.admins drop constraint if exists admins_role_check;
alter table public.admins add constraint admins_role_check check (role in ('admin', 'viewer', 'developer'));

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.admins where id = auth.uid() and role in ('admin', 'developer')) $$;
create function public.is_developer() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.admins where id = auth.uid() and role = 'developer') $$;
grant execute on function public.is_developer() to authenticated;

drop policy if exists admins_read on public.admins;
create policy admins_read on public.admins for select to authenticated
  using ((public.is_admin() and (role <> 'developer' or public.is_developer())) or id = auth.uid());

create function public.guard_developer_role() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Dashboard users only; the SQL editor and the service role are not limited.
  if coalesce(auth.role(), '') <> 'authenticated' or public.is_developer() then return coalesce(new, old); end if;
  if (tg_op in ('UPDATE', 'DELETE') and old.role = 'developer') or (tg_op in ('INSERT', 'UPDATE') and new.role = 'developer') then
    raise exception 'only a developer can change a developer account';
  end if;
  return coalesce(new, old);
end $$;
revoke all on function public.guard_developer_role() from public, anon, authenticated;
create trigger guard_developer_role before insert or update or delete on public.admins
  for each row execute function public.guard_developer_role();

-- Only a developer changes the monthly limit (saving the same value again is fine).
create function public.guard_monthly_limit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.key = 'ai_monthly_limit' and coalesce(auth.role(), '') = 'authenticated' and not public.is_developer()
     and (tg_op = 'INSERT' or new.value is distinct from old.value) then
    raise exception 'only the developer can change the monthly AI limit';
  end if;
  return new;
end $$;
revoke all on function public.guard_monthly_limit() from public, anon, authenticated;
create trigger guard_monthly_limit before insert or update on public.settings
  for each row execute function public.guard_monthly_limit();

-- ---------- usage per branch ----------
create function public.branch_of(p_kiosk uuid) returns text language sql stable security definer set search_path = public as
$$ select coalesce(nullif(trim(site), ''), 'No branch') from public.kiosks where id = p_kiosk $$;
revoke all on function public.branch_of(uuid) from public, anon, authenticated;

create table public.ai_usage_branch (
  month  date not null,
  branch text not null,
  n      integer not null default 0,
  primary key (month, branch)
);
alter table public.ai_usage_branch enable row level security;
revoke all on public.ai_usage_branch from anon, authenticated;
grant all on public.ai_usage_branch to service_role;
grant select on public.ai_usage_branch to authenticated;
create policy ai_usage_branch_read on public.ai_usage_branch for select to authenticated using (public.is_staff());

-- Every preview counted against a kiosk's daily cap also counts for its branch this month.
create function public.record_branch_usage() returns trigger language plpgsql security definer set search_path = public as $$
declare added int;
begin
  added := new.n - case when tg_op = 'UPDATE' then old.n else 0 end;
  if added <= 0 then return new; end if;
  insert into public.ai_usage_branch (month, branch, n)
  values (date_trunc('month', new.day)::date, coalesce(public.branch_of(new.kiosk_id), 'No branch'), added)
  on conflict (month, branch) do update set n = ai_usage_branch.n + excluded.n;
  return new;
end $$;
revoke all on function public.record_branch_usage() from public, anon, authenticated;
create trigger preview_usage_branch after insert or update of n on public.preview_usage
  for each row execute function public.record_branch_usage();

-- What this month's counter still holds.
insert into public.ai_usage_branch (month, branch, n)
select date_trunc('month', u.day)::date, coalesce(public.branch_of(u.kiosk_id), 'No branch'), sum(u.n)
from public.preview_usage u
where u.day >= date_trunc('month', now() at time zone public.tz())::date
group by 1, 2
on conflict (month, branch) do nothing;

-- ---------- reloads ----------
-- Approved reloads add images to one branch for the month they were added. Only the developer adds them.
alter table public.ai_reloads add column if not exists branch text check (length(branch) <= 120);
drop policy if exists ai_reloads_add on public.ai_reloads;
drop policy if exists ai_reloads_undo on public.ai_reloads;
revoke insert, delete on public.ai_reloads from authenticated;
grant insert (images, branch) on public.ai_reloads to authenticated;
create policy ai_reloads_add on public.ai_reloads for insert to authenticated with check (public.is_developer());

create table public.reload_requests (
  id              uuid primary key default gen_random_uuid(),
  branch          text not null check (length(branch) between 1 and 120),
  images          integer not null default 100 check (images between 1 and 100000),
  requested_by    text not null default '',
  created_at      timestamptz not null default now(),
  status          text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  decided_by      text,
  decided_at      timestamptz
);
-- One open request per branch at a time.
create unique index reload_requests_one_open on public.reload_requests (branch) where status = 'pending';
alter table public.reload_requests enable row level security;
revoke all on public.reload_requests from anon, authenticated;
grant all on public.reload_requests to service_role;
grant select on public.reload_requests to authenticated;
grant insert (branch, images) on public.reload_requests to authenticated;
create policy reload_requests_read on public.reload_requests for select to authenticated using (public.is_staff());
create policy reload_requests_add  on public.reload_requests for insert to authenticated with check (public.is_admin());

create function public.stamp_reload_request() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.requested_by := coalesce((select email from public.admins where id = auth.uid()), 'Server');
  new.status := 'pending'; new.decided_by := null; new.decided_at := null; new.created_at := now();
  return new;
end $$;
revoke all on function public.stamp_reload_request() from public, anon, authenticated;
create trigger stamp_reload_request before insert on public.reload_requests
  for each row execute function public.stamp_reload_request();

-- The developer approves (adds the images to that branch now) or declines a request.
create function public.decide_reload(p_id uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r public.reload_requests; who text;
begin
  if not public.is_developer() then raise exception 'forbidden'; end if;
  select * into r from public.reload_requests where id = p_id and status = 'pending' for update;
  if not found then raise exception 'not_pending'; end if;
  select email into who from public.admins where id = auth.uid();
  update public.reload_requests set status = case when p_approve then 'approved' else 'declined' end, decided_by = who, decided_at = now() where id = p_id;
  if p_approve then insert into public.ai_reloads (images, branch) values (r.images, r.branch); end if;
end $$;
revoke all on function public.decide_reload(uuid, boolean) from public, anon;
grant execute on function public.decide_reload(uuid, boolean) to authenticated;

-- ---------- status ----------
-- Every branch with a kiosk (or with usage, reloads or an open request this month), and where it stands.
create function public.ai_branch_status()
returns table (branch text, kiosks integer, used integer, monthly_limit integer, reloaded integer, allowance integer,
               request_id uuid, request_images integer, requested_by text, requested_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare m date := date_trunc('month', now() at time zone public.tz())::date; lim int;
begin
  if coalesce(auth.role(), '') = 'authenticated' and not public.is_staff() then raise exception 'forbidden'; end if;
  select coalesce(nullif(value, '')::int, 100) into lim from public.settings where key = 'ai_monthly_limit';
  lim := coalesce(lim, 100);
  return query
  with b as (
    select coalesce(nullif(trim(k.site), ''), 'No branch') as branch from public.kiosks k where not k.retired
    union select u.branch from public.ai_usage_branch u where u.month = m
    union select r.branch from public.ai_reloads r where r.branch is not null and (r.created_at at time zone public.tz())::date >= m
    union select q.branch from public.reload_requests q where q.status = 'pending'
  )
  select b.branch,
    (select count(*)::int from public.kiosks k where not k.retired and coalesce(nullif(trim(k.site), ''), 'No branch') = b.branch),
    coalesce((select u.n from public.ai_usage_branch u where u.month = m and u.branch = b.branch), 0),
    lim,
    coalesce((select sum(r.images)::int from public.ai_reloads r where r.branch = b.branch and (r.created_at at time zone public.tz())::date >= m), 0),
    lim + coalesce((select sum(r.images)::int from public.ai_reloads r where r.branch = b.branch and (r.created_at at time zone public.tz())::date >= m), 0),
    q.id, q.images, q.requested_by, q.created_at
  from b left join public.reload_requests q on q.branch = b.branch and q.status = 'pending'
  order by b.branch;
end $$;
revoke all on function public.ai_branch_status() from public, anon;
grant execute on function public.ai_branch_status() to authenticated, service_role;

-- AI images a kiosk's branch may still make this month. The kiosk API refuses previews at 0.
create function public.ai_branch_left(p_kiosk uuid) returns integer
language sql stable security definer set search_path = public as $$
  select s.allowance - s.used from public.ai_branch_status() s where s.branch = coalesce(public.branch_of(p_kiosk), 'No branch')
$$;
revoke all on function public.ai_branch_left(uuid) from public, anon, authenticated;
grant execute on function public.ai_branch_left(uuid) to service_role;

-- ---------- activity log ----------
create or replace function public.log_activity() returns trigger language plpgsql security definer set search_path = public as $$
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
      when 'ai_reloads' then coalesce(j->>'branch', 'All') || ': +' || coalesce(j->>'images', '0') || ' AI images'
      when 'reload_requests' then (j->>'branch') || ': ' || (j->>'images') || ' AI images (' || (j->>'status') || ')'
      else coalesce(j->>'name', '') end, 200));
  return coalesce(new, old);
end $$;
create trigger log_reload_requests after insert or update of status on public.reload_requests
  for each row execute function public.log_activity();
