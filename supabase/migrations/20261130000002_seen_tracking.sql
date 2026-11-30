-- Step 10: who has seen what on a ticket.
--
--   ticket_work_log_reads  when each user last opened a ticket's Work Log tab,
--                          so the tab can show how many entries are new
--   ticket_entry_views     the first time each user had a timeline or work log
--                          entry on screen; admins see "seen by" on every entry
--
-- Both are written only through the functions below, which check that the
-- user can see the ticket and the entry, so nobody can record views of things
-- hidden from them (internal notes, staff-only timeline entries).

-- ---------------------------------------------------------------------------
-- Work log: last opened
-- ---------------------------------------------------------------------------

create table public.ticket_work_log_reads (
  ticket_id bigint not null references public.tickets on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (ticket_id, user_id)
);

alter table public.ticket_work_log_reads enable row level security;

create policy "Users see their own read markers"
  on public.ticket_work_log_reads for select to authenticated
  using (user_id = auth.uid());

revoke insert, update, delete on public.ticket_work_log_reads from authenticated;

create function public.mark_work_logs_read(p_ticket_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.can_see_ticket(p_ticket_id) then
    return;
  end if;

  insert into public.ticket_work_log_reads (ticket_id, user_id, last_read_at)
  values (p_ticket_id, auth.uid(), now())
  on conflict (ticket_id, user_id) do update set last_read_at = excluded.last_read_at;
end;
$$;

-- ---------------------------------------------------------------------------
-- Timeline and work log entries: first seen
-- ---------------------------------------------------------------------------

create table public.ticket_entry_views (
  id bigint generated always as identity primary key,
  ticket_id bigint not null references public.tickets on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  -- A comment, activity or work log, with that entry's id. No foreign key
  -- because it points at three tables; deleting an entry clears its views
  -- through the triggers below.
  entry_type text not null check (entry_type in ('comment', 'activity', 'work_log')),
  entry_id bigint not null,
  -- The ticket's status when the entry was first seen.
  ticket_status public.ticket_status not null,
  seen_at timestamptz not null default now(),
  -- Only the first sighting is kept, so the table grows with entries x
  -- viewers, not with visits.
  unique (user_id, entry_type, entry_id)
);

create index ticket_entry_views_ticket_idx on public.ticket_entry_views (ticket_id, entry_type, entry_id);

alter table public.ticket_entry_views enable row level security;

-- Everyone needs their own rows to know what is still unseen; only admins
-- see everybody's (Laravel's TicketPolicy::viewEntrySeen()).
create policy "Users see their own views, admins see all"
  on public.ticket_entry_views for select to authenticated
  using (user_id = auth.uid() or private.is_admin());

revoke insert, update, delete on public.ticket_entry_views from authenticated;

-- The page reports entries that were on screen long enough, as keys like
-- "work_log-12". Only entries of this ticket that the user may see and did
-- not write are kept, and nothing is tracked once the ticket is closed.
create function public.mark_entries_seen(p_ticket_id bigint, p_keys text[])
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_status public.ticket_status;
  recorded int;
begin
  if auth.uid() is null or not private.can_see_ticket(p_ticket_id) then
    return 0;
  end if;

  select status into current_status from public.tickets where id = p_ticket_id;

  if current_status = 'closed' then
    return 0;
  end if;

  with wanted as (
    select distinct split_part(key, '-', 1) as entry_type, split_part(key, '-', 2)::bigint as entry_id
    from unnest(p_keys[1:200]) as key
    where key ~ '^(comment|activity|work_log)-[0-9]{1,18}$'
  )
  insert into public.ticket_entry_views (ticket_id, user_id, entry_type, entry_id, ticket_status)
  select p_ticket_id, auth.uid(), w.entry_type, w.entry_id, current_status
  from wanted w
  where
    (w.entry_type = 'comment' and exists (
      select 1 from public.ticket_comments c
      where c.id = w.entry_id and c.ticket_id = p_ticket_id and c.user_id <> auth.uid()
        and (not c.is_internal or private.is_staff())
    ))
    or (w.entry_type = 'work_log' and exists (
      select 1 from public.ticket_work_logs l
      where l.id = w.entry_id and l.ticket_id = p_ticket_id and l.user_id <> auth.uid()
    ))
    or (w.entry_type = 'activity' and exists (
      select 1 from public.ticket_activities a
      where a.id = w.entry_id and a.ticket_id = p_ticket_id and a.user_id is distinct from auth.uid()
        and (private.is_staff() or private.client_visible_activity(a.type))
    ))
  on conflict (user_id, entry_type, entry_id) do nothing;

  get diagnostics recorded = row_count;
  return recorded;
end;
$$;

-- Deleting a reply or work log entry forgets who saw it.
create function private.forget_entry_views()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.ticket_entry_views where entry_type = tg_argv[0] and entry_id = old.id;
  return null;
end;
$$;

create trigger ticket_comments_forget_views after delete on public.ticket_comments
  for each row execute function private.forget_entry_views('comment');
create trigger ticket_work_logs_forget_views after delete on public.ticket_work_logs
  for each row execute function private.forget_entry_views('work_log');

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------

revoke execute on function public.mark_work_logs_read, public.mark_entries_seen from public, anon;
grant execute on function public.mark_work_logs_read, public.mark_entries_seen to authenticated;
revoke execute on function private.forget_entry_views from public, anon, authenticated;
