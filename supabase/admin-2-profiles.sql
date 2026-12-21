-- Profile photos and names for admin users. Safe to run more than once.

alter table public.admins add column if not exists avatar_path text;

-- Anyone on the list can change their own name and photo, and nothing else about themselves.
create or replace function public.update_my_profile(new_name text, new_avatar text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not an admin'; end if;
  update public.admins
     set name = coalesce(nullif(btrim(new_name), ''), name),
         avatar_path = new_avatar
   where email = public.my_email();
end $$;
revoke all on function public.update_my_profile(text, text) from public, anon;
grant execute on function public.update_my_profile(text, text) to authenticated;

-- Photos live in a private storage folder; each person writes only inside their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "admins see avatars" on storage.objects;
drop policy if exists "admins add own avatar" on storage.objects;
drop policy if exists "admins change own avatar" on storage.objects;
drop policy if exists "admins remove own avatar" on storage.objects;

create policy "admins see avatars" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and public.is_admin());
create policy "admins add own avatar" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and public.is_admin() and (storage.foldername(name))[1] = public.my_email());
create policy "admins change own avatar" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = public.my_email())
  with check (bucket_id = 'avatars' and public.is_admin() and (storage.foldername(name))[1] = public.my_email());
create policy "admins remove own avatar" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = public.my_email());
