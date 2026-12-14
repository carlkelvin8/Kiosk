-- Fixes for the AI credits feature.
-- 1. A branch's usage follows its kiosks: usage is kept per kiosk, so renaming a kiosk's site no longer
--    gives it a fresh allowance, and a renamed branch keeps its reloads and its open request.
--    Deleting a kiosk does not give its images back.
-- 2. Checking the allowance and counting the preview happen in one locked step (no overshoot),
--    and a preview that fails gives its image back.
-- 3. This month's usage carries over in full, including days already purged from preview_usage.
-- 4. A GCash reference can back only one reload request (declined requests excepted).
-- 5. Every new reload names a branch; the old fleet-wide status function is removed.

-- ---------- usage per kiosk ----------
create table public.ai_usage_kiosk (
  month    date not null,
  kiosk_id uuid not null,          -- no foreign key: deleting a kiosk must not give its branch images back
  branch   text not null,
  n        integer not null default 0 check (n >= 0),
  primary key (month, kiosk_id)
);
create index ai_usage_kiosk_branch on public.ai_usage_kiosk (month, branch);
alter table public.ai_usage_kiosk enable row level security;
revoke all on public.ai_usage_kiosk from anon, authenticated;
grant all on public.ai_usage_kiosk to service_role;
grant select on public.ai_usage_kiosk to authenticated;
create policy ai_usage_kiosk_read on public.ai_usage_kiosk for select to authenticated using (public.is_staff());

-- This month so far: each kiosk's previews still in preview_usage, under the kiosk's branch today.
insert into public.ai_usage_kiosk (month, kiosk_id, branch, n)
select date_trunc('month', u.day)::date, u.kiosk_id, coalesce(public.branch_of(u.kiosk_id), 'No branch'), sum(u.n)
from public.preview_usage u
where u.day >= date_trunc('month', now() at time zone public.tz())::date
group by 1, 2, 3;
-- Older days of this month were already purged from preview_usage; keep them under the branch they were counted for.
insert into public.ai_usage_kiosk (month, kiosk_id, branch, n)
select b.month, md5('earlier:' || b.branch)::uuid, b.branch, b.n - coalesce(k.n, 0)
from public.ai_usage_branch b
left join (select month, branch, sum(n)::int as n from public.ai_usage_kiosk group by 1, 2) k on k.month = b.month and k.branch = b.branch
where b.month = date_trunc('month', now() at time zone public.tz())::date and b.n > coalesce(k.n, 0);

create or replace function public.record_branch_usage() returns trigger language plpgsql security definer set search_path = public as $$
declare added int;
begin
  added := new.n - case when tg_op = 'UPDATE' then old.n else 0 end;
  if added <= 0 then return new; end if;
  insert into public.ai_usage_kiosk (month, kiosk_id, branch, n)
  values (date_trunc('month', new.day)::date, new.kiosk_id, coalesce(public.branch_of(new.kiosk_id), 'No branch'), added)
  on conflict (month, kiosk_id) do update set n = ai_usage_kiosk.n + excluded.n, branch = excluded.branch;
  return new;
end $$;
drop table public.ai_usage_branch;

-- When a kiosk moves to another site its usage this month moves with it. When no kiosk is left on the old
-- name the branch was renamed, so this month's reloads and the open request move too.
create function public.move_kiosk_credits() returns trigger language plpgsql security definer set search_path = public as $$
declare m date := date_trunc('month', now() at time zone public.tz())::date;
        old_b text := coalesce(nullif(trim(old.site), ''), 'No branch');
        new_b text := coalesce(nullif(trim(new.site), ''), 'No branch');
begin
  if old_b = new_b then return new; end if;
  update public.ai_usage_kiosk set branch = new_b where kiosk_id = new.id and month = m;
  if not exists (select 1 from public.kiosks k where coalesce(nullif(trim(k.site), ''), 'No branch') = old_b) then
    update public.ai_usage_kiosk set branch = new_b where branch = old_b and month = m;
    update public.ai_reloads set branch = new_b where branch = old_b and (created_at at time zone public.tz())::date >= m;
    update public.reload_requests set branch = new_b where branch = old_b and status = 'pending'
      and not exists (select 1 from public.reload_requests q where q.branch = new_b and q.status = 'pending');
  end if;
  return new;
end $$;
revoke all on function public.move_kiosk_credits() from public, anon, authenticated;
create trigger move_kiosk_credits after update of site on public.kiosks
  for each row execute function public.move_kiosk_credits();

-- ---------- status ----------
create or replace function public.ai_branch_status()
returns table (branch text, kiosks integer, used integer, monthly_limit integer, reloaded integer, allowance integer,
               request_id uuid, request_images integer, requested_by text, requested_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare m date := date_trunc('month', now() at time zone public.tz())::date; lim int := public.ai_limit();
begin
  if coalesce(auth.role(), '') = 'authenticated' and not public.is_staff() then raise exception 'forbidden'; end if;
  return query
  with b as (
    select coalesce(nullif(trim(k.site), ''), 'No branch') as branch from public.kiosks k where not k.retired
    union select u.branch from public.ai_usage_kiosk u where u.month = m
    union select r.branch from public.ai_reloads r where r.branch is not null and (r.created_at at time zone public.tz())::date >= m
    union select q.branch from public.reload_requests q where q.status = 'pending'
  ), t as (
    select b.branch,
      (select count(*)::int from public.kiosks k where not k.retired and coalesce(nullif(trim(k.site), ''), 'No branch') = b.branch) as kiosks,
      coalesce((select sum(u.n)::int from public.ai_usage_kiosk u where u.month = m and u.branch = b.branch), 0) as used,
      coalesce((select sum(r.images)::int from public.ai_reloads r where r.branch = b.branch and (r.created_at at time zone public.tz())::date >= m), 0) as reloaded
    from b
  )
  select t.branch, t.kiosks, t.used, lim, t.reloaded, lim + t.reloaded, q.id, q.images, q.requested_by, q.created_at
  from t left join public.reload_requests q on q.branch = t.branch and q.status = 'pending'
  order by t.branch;
end $$;

-- Checks the branch's allowance and counts the preview in one step, one branch at a time, so the last
-- image of the month cannot be spent twice. Returns 'ok', 'monthly_limit' or 'daily_limit'.
create function public.use_ai_preview(p_kiosk uuid, p_cap int) returns text
language plpgsql security definer set search_path = public as $$
declare br text := coalesce(public.branch_of(p_kiosk), 'No branch'); left_n int;
begin
  perform pg_advisory_xact_lock(hashtext('ai_branch:' || br));
  select s.allowance - s.used into left_n from public.ai_branch_status() s where s.branch = br;
  if coalesce(left_n, public.ai_limit()) <= 0 then return 'monthly_limit'; end if;
  if not public.bump_preview_usage(p_kiosk, p_cap) then return 'daily_limit'; end if;
  return 'ok';
end $$;
revoke all on function public.use_ai_preview(uuid, int) from public, anon, authenticated;
grant execute on function public.use_ai_preview(uuid, int) to service_role;

-- A preview that failed made no image, so it gives that image back to the branch.
create function public.refund_ai_preview(p_kiosk uuid) returns void
language sql security definer set search_path = public as $$
  update public.ai_usage_kiosk set n = n - 1
  where kiosk_id = p_kiosk and month = date_trunc('month', now() at time zone public.tz())::date and n > 0
$$;
revoke all on function public.refund_ai_preview(uuid) from public, anon, authenticated;
grant execute on function public.refund_ai_preview(uuid) to service_role;

-- ---------- reloads ----------
create unique index reload_requests_one_ref on public.reload_requests (pay_reference)
  where pay_reference is not null and status <> 'declined';
alter table public.ai_reloads add constraint ai_reloads_branch_required check (branch is not null) not valid;
drop function if exists public.ai_month_status();
