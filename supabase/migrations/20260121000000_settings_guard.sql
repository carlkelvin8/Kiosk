-- Client admins can save Settings again: an upsert fires BEFORE INSERT even for rows that already exist,
-- so the limit guard now compares with the stored value instead of trusting tg_op.
-- Settings keys cannot be renamed from the dashboard (renaming rows moved the developer-only limit),
-- and the monthly limit must be a whole number from 10 to 1,000,000.

-- ---------- settings ----------
create or replace function public.guard_monthly_limit() returns trigger language plpgsql security definer set search_path = public as $$
declare stored text;
begin
  -- Dashboard users only; the SQL editor and the service role are not limited.
  if coalesce(auth.role(), '') <> 'authenticated' then return new; end if;
  if tg_op = 'UPDATE' and new.key is distinct from old.key then raise exception 'settings keys cannot be renamed'; end if;
  if new.key = 'ai_monthly_limit' then
    if new.value !~ '^[0-9]{1,7}$' or new.value::int not between 10 and 1000000 then
      raise exception 'monthly AI images must be 10 to 1,000,000';
    end if;
    select s.value into stored from public.settings s where s.key = 'ai_monthly_limit';
    if new.value is distinct from stored and not public.is_developer() then
      raise exception 'only the developer can change the monthly AI limit';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.guard_monthly_limit() from public, anon, authenticated;

-- The monthly limit as a number; anything unreadable counts as the default of 100.
create or replace function public.ai_limit() returns integer language sql stable security definer set search_path = public as $$
  select coalesce((select case when value ~ '^[0-9]{1,7}$' then value::int end from public.settings where key = 'ai_monthly_limit'), 100)
$$;
revoke all on function public.ai_limit() from public, anon;
grant execute on function public.ai_limit() to authenticated, service_role;

