-- Step 11: per-user preferences and saved ticket views.
--
--   profiles.muted_emails     email types the user switched off
--   profiles.font_size        text size from Settings -> Appearance
--   profiles.completed_tours  guided tours the user finished or skipped
--   saved_views               named ticket-list filters, private to each user

-- ---------------------------------------------------------------------------
-- Profile preferences
-- ---------------------------------------------------------------------------

alter table public.profiles
  -- Email templates (email_outbox.template) this user does not want. Anything
  -- not listed is sent.
  add column muted_emails text[] not null default '{}'
    check (muted_emails <@ array[
      'ticket_created', 'ticket_assigned', 'status_changed', 'new_comment',
      'new_work_log', 'ticket_merged', 'sla_alert', 'client_reminder'
    ]),
  add column font_size text not null default 'default'
    check (font_size in ('small', 'default', 'large', 'extra-large')),
  -- {"dashboard": "2026-11-30T09:00:00+08:00", ...}: when each tour was done.
  add column completed_tours jsonb not null default '{}'
    check (jsonb_typeof(completed_tours) = 'object');

-- Users may change these two on their own profile (the "Users update their
-- own profile" policy limits it to their row). Tours go through
-- complete_tour() so the stored value keeps its shape.
grant update (muted_emails, font_size) on public.profiles to authenticated;

create function public.complete_tour(p_tour text)
returns void
language sql
security definer
set search_path = ''
as $$
  -- A replay keeps the first date.
  update public.profiles
  set completed_tours = completed_tours || jsonb_build_object(p_tour, now())
  where id = auth.uid()
    and p_tour in ('dashboard', 'tickets', 'report-bug')
    and not completed_tours ? p_tour;
$$;

revoke execute on function public.complete_tour from public, anon;
grant execute on function public.complete_tour to authenticated;

-- ---------------------------------------------------------------------------
-- Muted emails are never queued
-- ---------------------------------------------------------------------------
-- Every email goes through queue_email(), so this one check covers triggers
-- and scheduled jobs alike. Recipients are matched by address, which is how
-- the outbox knows them.

create or replace function private.queue_email(p_to_email text, p_to_name text, p_template text, p_data jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.email_outbox (to_email, to_name, template, data)
  select p_to_email, p_to_name, p_template, p_data
  where not exists (
    select 1 from public.profiles
    where email = p_to_email and p_template = any(muted_emails)
  );
$$;

-- ---------------------------------------------------------------------------
-- Saved views
-- ---------------------------------------------------------------------------

create table public.saved_views (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  name varchar(60) not null check (length(trim(name)) > 0),
  -- The list's query string as key/value pairs, e.g. {"status": "open"}.
  filters jsonb not null check (jsonb_typeof(filters) = 'object'),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

alter table public.saved_views enable row level security;

create policy "Users see their own views"
  on public.saved_views for select to authenticated
  using (user_id = auth.uid());

create policy "Users save views for themselves"
  on public.saved_views for insert to authenticated
  with check (user_id = auth.uid());

create policy "Users delete their own views"
  on public.saved_views for delete to authenticated
  using (user_id = auth.uid());

revoke insert, update, delete on public.saved_views from authenticated;
grant insert (name, filters), delete on public.saved_views to authenticated;

-- Up to 20 views each, as in Laravel (Tickets\Index::MAX_SAVED_VIEWS).
create function private.limit_saved_views()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.saved_views where user_id = new.user_id) >= 20 then
    raise exception 'You can keep up to 20 views. Delete one to make room.' using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger saved_views_limit before insert on public.saved_views
  for each row execute function private.limit_saved_views();

revoke execute on function private.limit_saved_views from public, anon, authenticated;
