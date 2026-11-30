-- Step 3: tickets.
--
-- SLA columns (due dates, breaches, pause time) are added in step 6, the
-- conversation and status changes in step 4.

-- Enum values sort in the order they are declared, so ordering by priority
-- puts critical first, and by status follows the ticket's life.
create type public.ticket_priority as enum ('critical', 'high', 'medium', 'low');
create type public.ticket_status as enum (
  'open', 'acknowledged', 'in_progress', 'pending_client', 'resolved', 'closed', 'reopened'
);
create type public.ticket_category as enum ('bug', 'error', 'performance', 'data_issue', 'access', 'other');
create type public.ticket_environment as enum ('production', 'staging', 'development');

create table public.tickets (
  id bigint generated always as identity primary key,
  -- TKT-2026-00001, set by the trigger below. Used in URLs instead of the id.
  reference text not null unique,
  -- Copied from the system by the trigger, never taken from the browser.
  company_id bigint not null references public.companies on delete cascade,
  project_id bigint not null references public.projects on delete restrict,
  -- Defaults to whoever is logged in, so a client cannot file in someone else's name.
  reporter_id uuid not null default auth.uid() references public.profiles on delete restrict,
  assignee_id uuid references public.profiles on delete set null,
  title varchar(200) not null check (length(trim(title)) > 0),
  description text not null check (length(description) between 1 and 10000),
  steps_to_reproduce text check (length(steps_to_reproduce) <= 5000),
  environment public.ticket_environment not null default 'production',
  category public.ticket_category not null default 'bug',
  priority public.ticket_priority not null,
  status public.ticket_status not null default 'open',
  resolved_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index tickets_company_id_idx on public.tickets (company_id);
create index tickets_project_id_idx on public.tickets (project_id);
create index tickets_reporter_id_idx on public.tickets (reporter_id);
create index tickets_assignee_id_idx on public.tickets (assignee_id);
create index tickets_status_idx on public.tickets (status);
create index tickets_created_at_idx on public.tickets (created_at desc);

create trigger tickets_updated_at before update on public.tickets
  for each row execute function public.set_updated_at();

-- Fills in the columns the app must not trust the browser with. In a BEFORE
-- INSERT trigger the id has already been drawn from its sequence, so the
-- reference can use it.
create function public.prepare_new_ticket()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.company_id := (select company_id from public.projects where id = new.project_id);
  new.reference := format('TKT-%s-%s', to_char(new.created_at, 'YYYY'), lpad(new.id::text, 5, '0'));
  return new;
end;
$$;

create trigger tickets_prepare_new before insert on public.tickets
  for each row execute function public.prepare_new_ticket();

-- ---------------------------------------------------------------------------
-- Who can see and create tickets
-- ---------------------------------------------------------------------------

create function private.is_client_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select role = 'client' and is_client_admin from public.profiles where id = auth.uid() and is_active),
    false
  );
$$;

alter table public.tickets enable row level security;

-- Same rule as TicketPolicy::view() in Laravel.
create policy "Staff see every ticket"
  on public.tickets for select to authenticated
  using (private.is_staff());

create policy "Client admins see their company's tickets"
  on public.tickets for select to authenticated
  using (private.is_client_admin() and company_id = private.user_company_id());

create policy "Clients see the tickets they reported"
  on public.tickets for select to authenticated
  using (reporter_id = auth.uid() and company_id = private.user_company_id());

-- Only clients report bugs (staff work on them), only as themselves, and only
-- against an active system of their own, active company. The subquery on
-- projects runs with the client's own RLS, so it can only see their systems.
create policy "Clients report tickets on their own systems"
  on public.tickets for insert to authenticated
  with check (
    private.user_role() = 'client'
    and reporter_id = auth.uid()
    and exists (
      select 1
      from public.projects
      join public.companies on companies.id = projects.company_id
      where projects.id = project_id
        and projects.is_active
        and companies.is_active
        and projects.company_id = private.user_company_id()
    )
  );

-- The browser may only fill in the form's own fields. Status, assignee,
-- reference and company stay at their defaults or come from the trigger.
revoke insert, update on public.tickets from authenticated;
grant insert (project_id, title, description, steps_to_reproduce, environment, category, priority)
  on public.tickets to authenticated;
