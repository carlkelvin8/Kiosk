-- A reload request now carries the client's GCash payment and the invoice details.
-- The developer checks the reference number against GCash before approving.
alter table public.reload_requests
  add column pay_reference text check (pay_reference ~ '^[0-9]{6,20}$'),
  add column pay_amount    numeric(12,2) check (pay_amount > 0 and pay_amount <= 10000000),
  add column bill_name     text check (length(bill_name) between 2 and 160),
  add column bill_tin      text check (bill_tin = '' or bill_tin ~ '^[0-9-]{9,20}$'),
  add column bill_address  text check (length(bill_address) between 5 and 300),
  add column bill_email    text check (bill_email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$');

grant insert (branch, images, pay_reference, pay_amount, bill_name, bill_tin, bill_address, bill_email) on public.reload_requests to authenticated;

-- Invoice details (TIN, address, email) are for admins and the developer, not viewers.
drop policy reload_requests_read on public.reload_requests;
create policy reload_requests_read on public.reload_requests for select to authenticated using (public.is_admin());

-- Every new request must say how it was paid and who the invoice is for.
create or replace function public.stamp_reload_request() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.pay_reference is null or new.pay_amount is null or new.bill_name is null or new.bill_address is null or new.bill_email is null then
    raise exception 'payment_required';
  end if;
  new.bill_tin := coalesce(new.bill_tin, '');
  new.requested_by := coalesce((select email from public.admins where id = auth.uid()), 'Server');
  new.status := 'pending'; new.decided_by := null; new.decided_at := null; new.created_at := now();
  return new;
end $$;
revoke all on function public.stamp_reload_request() from public, anon, authenticated;
