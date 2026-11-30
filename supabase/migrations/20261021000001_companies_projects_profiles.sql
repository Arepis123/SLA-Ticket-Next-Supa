-- Step 1: who is who.
--
-- Supabase Auth owns the login itself (auth.users: email, password, 2FA).
-- Everything the app needs to know about a person lives in public.profiles,
-- one row per auth user, created automatically by the trigger below.

create type public.user_role as enum ('admin', 'internal', 'client');

-- Keeps updated_at current on every UPDATE, like Laravel's timestamps().
create function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.companies (
  id bigint generated always as identity primary key,
  name text not null,
  email text,
  phone text,
  contact_person text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A company's systems. Called "projects" in the database, "systems" in the UI.
create table public.projects (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies on delete cascade,
  name text not null,
  code varchar(20),
  url text,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index projects_company_id_idx on public.projects (company_id);

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null,
  email text not null,
  role public.user_role not null default 'client',
  company_id bigint references public.companies on delete restrict,
  -- A client who sees every ticket of their company, not only their own.
  is_client_admin boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint clients_belong_to_a_company check (role <> 'client' or company_id is not null),
  constraint only_clients_are_client_admins check (role = 'client' or not is_client_admin)
);

create index profiles_company_id_idx on public.profiles (company_id);

create trigger companies_updated_at before update on public.companies
  for each row execute function public.set_updated_at();
create trigger projects_updated_at before update on public.projects
  for each row execute function public.set_updated_at();
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- New auth user -> profile
-- ---------------------------------------------------------------------------
-- Role and company come from app_metadata, which only the server (service
-- role key) can write. user_metadata is editable by the user themselves, so it
-- is only trusted for the display name.

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name, email, role, company_id, is_client_admin)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), split_part(new.email, '@', 1)),
    new.email,
    coalesce((new.raw_app_meta_data ->> 'role')::public.user_role, 'client'),
    (new.raw_app_meta_data ->> 'company_id')::bigint,
    coalesce((new.raw_app_meta_data ->> 'is_client_admin')::boolean, false)
  );

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Helpers for the access rules
-- ---------------------------------------------------------------------------
-- They live in a "private" schema so the API cannot call them directly, and
-- run as "security definer" so a policy on profiles can read profiles without
-- triggering its own policy again (infinite recursion). A deactivated user
-- gets null everywhere, so every policy treats them as having no access.

create schema private;
grant usage on schema private to authenticated;

create function private.user_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = auth.uid() and is_active;
$$;

create function private.user_company_id()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select company_id from public.profiles where id = auth.uid() and is_active;
$$;

create function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.user_role() in ('admin', 'internal'), false);
$$;

create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.user_role() = 'admin', false);
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
-- With RLS on, a table returns nothing unless a policy allows it. This is
-- what replaces Laravel's Gates and Policies: the rules sit in the database,
-- so no page can forget to check them.

alter table public.companies enable row level security;
alter table public.projects enable row level security;
alter table public.profiles enable row level security;

-- Companies: staff see all, clients see only their own.
create policy "Staff see every company"
  on public.companies for select to authenticated
  using (private.is_staff());

create policy "Clients see their own company"
  on public.companies for select to authenticated
  using (id = private.user_company_id());

create policy "Admins manage companies"
  on public.companies for all to authenticated
  using (private.is_admin())
  with check (private.is_admin());

-- Projects (systems): same shape as companies.
create policy "Staff see every system"
  on public.projects for select to authenticated
  using (private.is_staff());

create policy "Clients see their company's systems"
  on public.projects for select to authenticated
  using (company_id = private.user_company_id());

create policy "Admins manage systems"
  on public.projects for all to authenticated
  using (private.is_admin())
  with check (private.is_admin());

-- Profiles: everyone sees themselves, staff see everyone, clients see their
-- colleagues (so a client admin can see who reported a ticket).
create policy "Users see their own profile"
  on public.profiles for select to authenticated
  using (id = auth.uid());

create policy "Staff see every profile"
  on public.profiles for select to authenticated
  using (private.is_staff());

create policy "Clients see colleagues"
  on public.profiles for select to authenticated
  using (company_id = private.user_company_id());

create policy "Users update their own profile"
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- RLS decides which rows; column privileges decide which columns. Without
-- this, "update their own profile" would let a client make themselves admin.
-- Role, company and status changes go through the server with the service
-- role key instead, after checking the caller is an admin.
revoke update on public.profiles from authenticated;
grant update (name) on public.profiles to authenticated;
