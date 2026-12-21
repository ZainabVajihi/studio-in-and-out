-- Read-only: are the admins' logins created and confirmed?
select a.name, a.role, a.active,
       (u.id is not null) as login_exists,
       (u.email_confirmed_at is not null) as confirmed,
       u.last_sign_in_at
  from public.admins a left join auth.users u on lower(u.email) = a.email
 order by a.name;
select count(*) as other_logins_not_on_admin_list
  from auth.users u where not exists (select 1 from public.admins a where a.email = lower(u.email));
