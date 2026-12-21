-- Reminders: meetings, purchases, site visits, payments due, deliveries, anything.
-- Safe to run more than once. Secrets (notification keys) are NOT in this file: the
-- "Set up notifications" GitHub job creates them straight in the database.

-- Types of reminder, editable in Settings.
create table if not exists public.reminder_types (
  id         bigint generated always as identity primary key,
  name       text not null check (btrim(name) <> ''),
  icon       text not null default 'bell',
  sort_order int not null default 100,
  archived   boolean not null default false
);
create unique index if not exists reminder_types_name_key on public.reminder_types (public.name_key(name));
insert into public.reminder_types (name, icon, sort_order) values
  ('Payment', 'wallet', 1), ('Meeting', 'users', 2), ('Purchase', 'cart', 3),
  ('Site visit', 'hardhat', 4), ('Delivery', 'truck', 5), ('Other', 'bell', 6)
on conflict do nothing;

create table if not exists public.reminders (
  id            uuid primary key default gen_random_uuid(),
  type_id       bigint not null references public.reminder_types(id),
  title         text not null check (btrim(title) <> ''),
  site_id       bigint references public.sites(id),
  due_at        timestamptz not null,
  remind_before int not null default 60 check (remind_before >= 0),   -- minutes
  repeat        text not null default 'none' check (repeat in ('none', 'daily', 'weekly', 'monthly')),
  assignees     text[] not null check (cardinality(assignees) > 0),   -- admin emails
  notes         text,
  status        text not null default 'open' check (status in ('open', 'done')),
  done_by       text,
  done_at       timestamptz,
  notified_for  timestamptz,      -- the due time a notification was last sent for
  created_by    text not null default public.my_email(),
  created_at    timestamptz not null default now(),
  updated_by    text,
  updated_at    timestamptz,
  deleted_at    timestamptz
);
create index if not exists reminders_due on public.reminders (status, due_at) where deleted_at is null;

-- each phone that has turned on notifications
create table if not exists public.push_subscriptions (
  endpoint    text primary key,
  email       text not null default public.my_email(),
  p256dh      text not null,
  auth        text not null,
  user_agent  text,
  created_at  timestamptz not null default now()
);

create or replace function public.reminders_stamp() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.updated_by := public.my_email();
    new.updated_at := now();
    if new.status = 'done' and old.status <> 'done' then new.done_by := public.my_email(); new.done_at := now(); end if;
    if new.status = 'open' then new.done_by := null; new.done_at := null; end if;
  else
    new.created_by := coalesce(nullif(public.my_email(), ''), new.created_by);
    new.created_at := now();
  end if;
  return new;
end $$;
drop trigger if exists reminders_stamp on public.reminders;
create trigger reminders_stamp before insert or update on public.reminders for each row execute function public.reminders_stamp();
drop trigger if exists audit on public.reminders;
create trigger audit after insert or update or delete on public.reminders for each row execute function public.audit();

alter table public.reminder_types enable row level security;
drop policy if exists "read" on public.reminder_types;
drop policy if exists "manage" on public.reminder_types;
create policy "read"   on public.reminder_types for select to authenticated using (public.is_admin());
create policy "manage" on public.reminder_types for all to authenticated using (public.is_owner()) with check (public.is_owner());
revoke all on public.reminder_types from anon;
grant select, insert, update on public.reminder_types to authenticated;
drop trigger if exists audit on public.reminder_types;
create trigger audit after insert or update or delete on public.reminder_types for each row execute function public.audit();

alter table public.reminders enable row level security;
alter table public.push_subscriptions enable row level security;
drop policy if exists "read" on public.reminders;
drop policy if exists "add" on public.reminders;
drop policy if exists "change" on public.reminders;
drop policy if exists "own phones" on public.push_subscriptions;

-- every admin sees all reminders; anyone can add; owners, the creator and the people it's for can change it
create policy "read"   on public.reminders for select to authenticated using (public.is_admin());
create policy "add"    on public.reminders for insert to authenticated with check (public.is_admin() and deleted_at is null);
create policy "change" on public.reminders for update to authenticated
  using (public.is_admin() and (public.is_owner() or created_by = public.my_email() or public.my_email() = any(assignees)))
  with check (public.is_admin());
-- each person manages only their own phones
create policy "own phones" on public.push_subscriptions for all to authenticated
  using (email = public.my_email()) with check (email = public.my_email() and public.is_admin());

revoke all on public.reminders, public.push_subscriptions from anon;
grant select, insert, update on public.reminders to authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'reminders') then
    alter publication supabase_realtime add table public.reminders;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'reminder_types') then
    alter publication supabase_realtime add table public.reminder_types;
  end if;
end $$;

-- ---------- notifications ----------
-- Keys live in a schema the website's API can't see.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.push_config (
  id            int primary key default 1 check (id = 1),
  vapid_public  text not null,
  vapid_private text not null,
  cron_secret   text not null,
  contact       text not null default 'mailto:studioinandoutk@gmail.com'
);

-- The app asks for the public key when a phone turns on notifications.
create or replace function public.push_public_key() returns text
language sql stable security definer set search_path = public, private as $$
  select vapid_public from private.push_config where public.is_admin()
$$;
revoke all on function public.push_public_key() from public, anon;
grant execute on function public.push_public_key() to authenticated;

-- Called every minute by the website's sender, with the secret only the database knows.
-- Returns what to send and marks it sent, so nothing goes out twice.
create or replace function public.push_due(secret text) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare cfg private.push_config; jobs jsonb;
begin
  select * into cfg from private.push_config;
  if cfg is null or secret is distinct from cfg.cron_secret then raise exception 'not allowed'; end if;
  with due as (
    update public.reminders r set notified_for = r.due_at
     where r.deleted_at is null and r.status = 'open'
       and r.notified_for is distinct from r.due_at
       and now() >= r.due_at - make_interval(mins => r.remind_before)
       and now() <  r.due_at + interval '1 day'          -- don't send very old ones after downtime
    returning r.*
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
           'title', d.title, 'type', (select name from public.reminder_types where id = d.type_id), 'due_at', d.due_at, 'id', d.id,
           'site', (select name from public.sites where id = d.site_id))), '[]'::jsonb)
    into jobs
    from due d join public.push_subscriptions s on s.email = any(d.assignees);
  return jsonb_build_object('vapid_public', cfg.vapid_public, 'vapid_private', cfg.vapid_private, 'contact', cfg.contact, 'jobs', jobs);
end $$;

-- The sender removes phones that have uninstalled the app or turned notifications off.
create or replace function public.push_forget(secret text, gone text[]) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  if secret is distinct from (select cron_secret from private.push_config) then raise exception 'not allowed'; end if;
  delete from public.push_subscriptions where endpoint = any(gone);
end $$;
revoke all on function public.push_due(text), public.push_forget(text, text[]) from public;
grant execute on function public.push_due(text), public.push_forget(text, text[]) to anon, authenticated;
