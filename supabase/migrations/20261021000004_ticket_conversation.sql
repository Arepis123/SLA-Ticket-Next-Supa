-- Step 4: the ticket conversation.
--
--   ticket_comments    replies (everyone) and internal notes (staff only)
--   ticket_work_logs   what staff did, as rich text; clients can read them
--   ticket_activities  the timeline: opened, status/priority/assignee changes
--
-- Several rules that TicketManager enforced in Laravel live in triggers here,
-- so they hold however a change is made (a page, a script, the API).

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.ticket_activities (
  id bigint generated always as identity primary key,
  ticket_id bigint not null references public.tickets on delete cascade,
  -- Who did it; null for the system (auto-close in step 7).
  user_id uuid references public.profiles on delete set null,
  type text not null,
  properties jsonb,
  created_at timestamptz not null default now()
);

create index ticket_activities_ticket_idx on public.ticket_activities (ticket_id, created_at);

create table public.ticket_comments (
  id bigint generated always as identity primary key,
  ticket_id bigint not null references public.tickets on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete restrict,
  body text not null check (length(trim(body)) between 1 and 10000),
  is_internal boolean not null default false,
  created_at timestamptz not null default now()
);

create index ticket_comments_ticket_idx on public.ticket_comments (ticket_id, created_at);

create table public.ticket_work_logs (
  id bigint generated always as identity primary key,
  ticket_id bigint not null references public.tickets on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete restrict,
  -- HTML from the editor. Cleaned again when displayed, never trusted as is.
  body text not null check (length(body) between 1 and 20000),
  created_at timestamptz not null default now()
);

create index ticket_work_logs_ticket_idx on public.ticket_work_logs (ticket_id, created_at);

-- ---------------------------------------------------------------------------
-- Ticket changes: timestamps, checks and the timeline
-- ---------------------------------------------------------------------------

create function public.before_ticket_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assignee_id is distinct from old.assignee_id and new.assignee_id is not null
     and not exists (
       select 1 from public.profiles
       where id = new.assignee_id and role in ('admin', 'internal') and is_active
     ) then
    raise exception 'Tickets can only be assigned to active staff.' using errcode = 'check_violation';
  end if;

  if new.status is distinct from old.status then
    if new.status = 'resolved' then
      new.resolved_at := now();
    elsif new.status = 'closed' then
      new.closed_at := now();
      new.resolved_at := coalesce(new.resolved_at, now());
    elsif new.status in ('open', 'acknowledged', 'in_progress', 'reopened') then
      -- Back to work: it is no longer resolved.
      new.resolved_at := null;
      new.closed_at := null;
    end if;
  end if;

  return new;
end;
$$;

create trigger tickets_before_update before update on public.tickets
  for each row execute function public.before_ticket_update();

-- auth.uid() is whoever made the request, so the timeline shows who did it.
create function public.log_ticket_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.ticket_activities (ticket_id, user_id, type)
    values (new.id, new.reporter_id, 'created');
    return null;
  end if;

  if new.status is distinct from old.status then
    insert into public.ticket_activities (ticket_id, user_id, type, properties)
    values (new.id, auth.uid(), 'status_changed', jsonb_build_object('from', old.status, 'to', new.status));
  end if;

  if new.priority is distinct from old.priority then
    insert into public.ticket_activities (ticket_id, user_id, type, properties)
    values (new.id, auth.uid(), 'priority_changed', jsonb_build_object('from', old.priority, 'to', new.priority));
  end if;

  if new.assignee_id is distinct from old.assignee_id then
    insert into public.ticket_activities (ticket_id, user_id, type, properties)
    values (new.id, auth.uid(), 'assigned', jsonb_build_object(
      'to', (select name from public.profiles where id = new.assignee_id)
    ));
  end if;

  return null;
end;
$$;

create trigger tickets_log_changes after insert or update on public.tickets
  for each row execute function public.log_ticket_changes();

-- The sample tickets were inserted before this trigger existed.
insert into public.ticket_activities (ticket_id, user_id, type, created_at)
select id, reporter_id, 'created', created_at from public.tickets;

-- A new reply or work log bumps the ticket's "last updated". A client
-- answering a "pending client" ticket also hands it back to the team.
create function public.after_ticket_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.tickets
  set
    updated_at = now(),
    status = case
      when tg_table_name = 'ticket_comments' and status = 'pending_client'
           and (select role from public.profiles where id = new.user_id) = 'client'
        then 'in_progress'
      else status
    end
  where id = new.ticket_id;

  return null;
end;
$$;

create trigger ticket_comments_after_insert after insert on public.ticket_comments
  for each row execute function public.after_ticket_message();
create trigger ticket_work_logs_after_insert after insert on public.ticket_work_logs
  for each row execute function public.after_ticket_message();

-- ---------------------------------------------------------------------------
-- Client: confirm the fix, or reopen with a reason
-- ---------------------------------------------------------------------------
-- A database function the app calls with supabase.rpc(). Running as
-- "security definer" lets it update the ticket although clients have no
-- update rights at all; in exchange it must check everything itself.

create function public.respond_to_resolution(p_ticket_id bigint, p_accept boolean, p_message text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  ticket public.tickets;
begin
  select * into ticket from public.tickets where id = p_ticket_id for update;

  -- Same visibility rule as the tickets policies.
  if not found
     or private.user_role() is distinct from 'client'
     or ticket.company_id is distinct from private.user_company_id()
     or not (ticket.reporter_id = auth.uid() or private.is_client_admin()) then
    raise exception 'Ticket not found.' using errcode = 'no_data_found';
  end if;

  if ticket.status <> 'resolved' then
    raise exception 'This ticket is not waiting for your confirmation.' using errcode = 'check_violation';
  end if;

  if p_accept then
    update public.tickets set status = 'closed' where id = p_ticket_id;
  else
    if coalesce(trim(p_message), '') = '' then
      raise exception 'Please tell us what is still not working.' using errcode = 'check_violation';
    end if;

    insert into public.ticket_comments (ticket_id, user_id, body) values (p_ticket_id, auth.uid(), trim(p_message));
    update public.tickets set status = 'reopened' where id = p_ticket_id;
  end if;
end;
$$;

revoke execute on function public.respond_to_resolution from public, anon;
grant execute on function public.respond_to_resolution to authenticated;

-- Trigger functions must not be callable through the API.
revoke execute on function public.before_ticket_update, public.log_ticket_changes, public.after_ticket_message
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
-- "exists (select 1 from public.tickets where id = ticket_id)" runs with the
-- user's own RLS on tickets, so "can see the ticket" reuses the step 3 rules.

alter table public.ticket_activities enable row level security;
alter table public.ticket_comments enable row level security;
alter table public.ticket_work_logs enable row level security;

-- Staff may update tickets, but only these columns; the triggers do the rest.
create policy "Staff update tickets"
  on public.tickets for update to authenticated
  using (private.is_staff())
  with check (private.is_staff());
grant update (status, priority, assignee_id) on public.tickets to authenticated;

-- Clients see when the ticket was opened and how its status moved, not the
-- team's internal reshuffling of priority and assignee.
create policy "See the timeline of visible tickets"
  on public.ticket_activities for select to authenticated
  using (
    exists (select 1 from public.tickets where id = ticket_id)
    and (private.is_staff() or type in ('created', 'status_changed', 'auto_closed'))
  );

create policy "See replies, and internal notes if staff"
  on public.ticket_comments for select to authenticated
  using (
    exists (select 1 from public.tickets where id = ticket_id)
    and (not is_internal or private.is_staff())
  );

-- Anyone who can see the ticket may reply, except clients on a closed one.
create policy "Reply to visible tickets"
  on public.ticket_comments for insert to authenticated
  with check (
    user_id = auth.uid()
    and (not is_internal or private.is_staff())
    and exists (
      select 1 from public.tickets
      where id = ticket_id and (private.is_staff() or status <> 'closed')
    )
  );

create policy "Staff delete their own replies and notes"
  on public.ticket_comments for delete to authenticated
  using (private.is_staff() and user_id = auth.uid());

create policy "See work logs of visible tickets"
  on public.ticket_work_logs for select to authenticated
  using (exists (select 1 from public.tickets where id = ticket_id));

create policy "Staff log work"
  on public.ticket_work_logs for insert to authenticated
  with check (
    private.is_staff()
    and user_id = auth.uid()
    and exists (select 1 from public.tickets where id = ticket_id)
  );

create policy "Staff delete their own work logs"
  on public.ticket_work_logs for delete to authenticated
  using (private.is_staff() and user_id = auth.uid());

revoke insert, update, delete on public.ticket_activities, public.ticket_comments, public.ticket_work_logs
  from authenticated;
grant insert (ticket_id, body, is_internal), delete on public.ticket_comments to authenticated;
grant insert (ticket_id, body), delete on public.ticket_work_logs to authenticated;
