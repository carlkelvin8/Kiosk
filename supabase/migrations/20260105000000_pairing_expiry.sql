-- Pairing codes expire (7 days) so a leaked or forgotten code cannot be used later.
alter table public.kiosks add column if not exists pairing_expires_at timestamptz default now() + interval '7 days';
update public.kiosks set pairing_expires_at = now() + interval '7 days' where pairing_code is not null and pairing_expires_at is null;

create or replace function public.reset_pairing(target uuid) returns text language plpgsql security definer set search_path = public as $$
declare code text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  code := public.gen_pairing_code();
  update public.kiosks set pairing_code = code, pairing_expires_at = now() + interval '7 days', secret_hash = null, reported_status = 'offline' where id = target;
  if not found then raise exception 'kiosk not found' using errcode = 'P0002'; end if;
  return code;
end $$;
