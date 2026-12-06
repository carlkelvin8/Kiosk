-- Public bucket for hairstyle thumbnails (catalog art, not customer data). Only admins may write.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('thumbnails', 'thumbnails', true, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 1048576, allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

create policy thumbnails_admin_insert on storage.objects for insert to authenticated with check (bucket_id = 'thumbnails' and public.is_admin());
create policy thumbnails_admin_update on storage.objects for update to authenticated using (bucket_id = 'thumbnails' and public.is_admin());
create policy thumbnails_admin_delete on storage.objects for delete to authenticated using (bucket_id = 'thumbnails' and public.is_admin());
