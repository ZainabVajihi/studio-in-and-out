-- Studio In & Out admin: accounts book (phase 1).
-- Safe to run more than once. Applied with the "Database update" GitHub job.

-- ---------- who may use /admin ----------
create table if not exists public.admins (
  email      text primary key check (email = lower(email)),
  name       text not null,
  role       text not null default 'staff' check (role in ('owner', 'staff')),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.admins (email, name, role) values
  ('abdeali2131@gmail.com', 'Abdeali', 'owner'),
  ('sakinabhav@gmail.com',  'Sakina',  'owner')
on conflict (email) do nothing;

-- The logged-in person's verified email, from their login token.
create or replace function public.my_email() returns text
language sql stable as $$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where email = public.my_email() and active)
$$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where email = public.my_email() and active and role = 'owner')
$$;

-- ---------- lists ----------
-- Names are kept to one spelling: "Ramesh  Tiles" and "ramesh tiles" are the same entry.
create or replace function public.name_key(n text) returns text
language sql immutable as $$ select lower(regexp_replace(btrim(n), '\s+', ' ', 'g')) $$;

create table if not exists public.sites (
  id         bigint generated always as identity primary key,
  name       text not null check (btrim(name) <> ''),
  archived   boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists sites_name_key on public.sites (public.name_key(name));

create table if not exists public.parties (
  id         bigint generated always as identity primary key,
  name       text not null check (btrim(name) <> ''),
  phone      text,
  trade      text,
  created_at timestamptz not null default now()
);
create unique index if not exists parties_name_key on public.parties (public.name_key(name));

create table if not exists public.payment_modes (
  id         bigint generated always as identity primary key,
  name       text not null check (btrim(name) <> ''),
  sort_order int not null default 100
);
create unique index if not exists payment_modes_name_key on public.payment_modes (public.name_key(name));
insert into public.payment_modes (name, sort_order) values
  ('Cash', 1), ('Bank transfer', 2), ('Cheque', 3), ('UPI', 4)
on conflict do nothing;

create table if not exists public.settings (
  id              int primary key default 1 check (id = 1),
  green_limit     numeric(14,2) not null default 100000,
  currency        text not null default '₹',
  fy_start_month  int not null default 4 check (fy_start_month between 1 and 12),
  updated_at      timestamptz not null default now()
);
insert into public.settings (id) values (1) on conflict do nothing;

-- ---------- the account book ----------
create table if not exists public.entries (
  id          uuid primary key default gen_random_uuid(),
  type        text not null check (type in ('pay', 'credit')),
  site_id     bigint not null references public.sites(id),
  party_id    bigint references public.parties(id),          -- payments: who was paid
  mode        text,                                           -- credits: how it was received
  amount      numeric(14,2) not null check (amount > 0),     -- exact, no rounding errors
  entry_date  date not null default (now() at time zone 'Asia/Kolkata')::date,
  note        text,
  ref_no      text,                                           -- cheque / UPI / bill number
  created_by  text not null default public.my_email(),
  created_at  timestamptz not null default now(),
  updated_by  text,
  updated_at  timestamptz,
  deleted_by  text,
  deleted_at  timestamptz,                                    -- "deleted" entries are kept and can be restored
  check ((type = 'pay' and party_id is not null) or (type = 'credit' and mode is not null))
);
create index if not exists entries_site_date on public.entries (site_id, entry_date);

-- Who changed it and when is filled in by the database, not the app.
create or replace function public.entries_stamp() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    if new.deleted_at is not null and old.deleted_at is null then
      new.deleted_by := public.my_email();
      new.deleted_at := now();
    elsif new.deleted_at is null then
      new.deleted_by := null;
      new.updated_by := public.my_email();
      new.updated_at := now();
    end if;
  else
    new.created_by := coalesce(nullif(public.my_email(), ''), new.created_by);
    new.created_at := now();
  end if;
  return new;
end $$;
drop trigger if exists entries_stamp on public.entries;
create trigger entries_stamp before insert or update on public.entries
  for each row execute function public.entries_stamp();

-- ---------- audit log: every add, edit and delete ----------
create table if not exists public.audit_log (
  id         bigint generated always as identity primary key,
  table_name text not null,
  row_id     text not null,
  action     text not null,
  old_data   jsonb,
  new_data   jsonb,
  done_by    text,
  done_at    timestamptz not null default now()
);

create or replace function public.audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log (table_name, row_id, action, old_data, new_data, done_by)
  values (
    tg_table_name,
    coalesce((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'id', (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'email', ''),
    case when tg_op = 'UPDATE' and new is distinct from old and to_jsonb(new) ? 'deleted_at'
              and (to_jsonb(new) ->> 'deleted_at') is not null and (to_jsonb(old) ->> 'deleted_at') is null then 'delete'
         when tg_op = 'UPDATE' and to_jsonb(new) ? 'deleted_at'
              and (to_jsonb(new) ->> 'deleted_at') is null and (to_jsonb(old) ->> 'deleted_at') is not null then 'restore'
         else lower(tg_op) end,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end,
    nullif(public.my_email(), '')
  );
  return coalesce(new, old);
end $$;

do $$ declare t text; begin
  foreach t in array array['entries', 'sites', 'parties', 'payment_modes', 'settings', 'admins'] loop
    execute format('drop trigger if exists audit on public.%I', t);
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function public.audit()', t);
  end loop;
end $$;

-- ---------- security: only listed admins see anything ----------
alter table public.admins        enable row level security;
alter table public.sites         enable row level security;
alter table public.parties       enable row level security;
alter table public.payment_modes enable row level security;
alter table public.settings      enable row level security;
alter table public.entries       enable row level security;
alter table public.audit_log     enable row level security;

do $$ declare p record; begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public'
    and tablename in ('admins','sites','parties','payment_modes','settings','entries','audit_log') loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- admins: everyone on the list can see the list; only owners change it
create policy "admins read"   on public.admins for select to authenticated using (public.is_admin());
create policy "owners manage" on public.admins for all    to authenticated using (public.is_owner()) with check (public.is_owner());

-- sites and contractors: any admin can read and add; owners rename or archive
create policy "read"   on public.sites   for select to authenticated using (public.is_admin());
create policy "add"    on public.sites   for insert to authenticated with check (public.is_admin());
create policy "change" on public.sites   for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "read"   on public.parties for select to authenticated using (public.is_admin());
create policy "add"    on public.parties for insert to authenticated with check (public.is_admin());
create policy "change" on public.parties for update to authenticated using (public.is_owner()) with check (public.is_owner());

-- payment modes and settings: owners only change them
create policy "read"   on public.payment_modes for select to authenticated using (public.is_admin());
create policy "manage" on public.payment_modes for all    to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "read"   on public.settings      for select to authenticated using (public.is_admin());
create policy "change" on public.settings      for update to authenticated using (public.is_owner()) with check (public.is_owner());

-- entries: any admin adds; owners edit, delete and restore. Nobody erases a row for good.
create policy "read"   on public.entries for select to authenticated using (public.is_admin());
create policy "add"    on public.entries for insert to authenticated with check (public.is_admin() and deleted_at is null);
create policy "change" on public.entries for update to authenticated using (public.is_owner()) with check (public.is_owner());

-- audit log: owners can read it; only the database writes it
create policy "read" on public.audit_log for select to authenticated using (public.is_owner());

-- New Supabase projects give no table access by default. The public website gets none of these.
revoke all on public.admins, public.sites, public.parties, public.payment_modes, public.settings, public.entries, public.audit_log from anon;
grant select, insert, update, delete on public.admins, public.payment_modes to authenticated;
grant select, insert, update on public.sites, public.parties, public.entries to authenticated;
grant select, update on public.settings to authenticated;
grant select on public.audit_log to authenticated;
grant execute on function public.is_admin(), public.is_owner(), public.my_email(), public.name_key(text) to authenticated;

-- Live updates: when one owner saves an entry, the other's screen refreshes.
do $$ declare t text; begin
  foreach t in array array['entries', 'sites', 'parties', 'payment_modes', 'settings'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
