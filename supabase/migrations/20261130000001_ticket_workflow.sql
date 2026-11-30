-- Step 9: catching up with the Laravel app's ticket workflow (Oct–Nov 2026).
--
--   1. Fix type: staff say how a ticket was dealt with when resolving or
--      closing it (code change, data fix, not related).
--   2. Corrections: staff can move a ticket to another system of the same
--      client, or change its type, when the client picked the wrong one.
--   3. Merging: a duplicate report folds into the ticket that carries the
--      work. It closes, and its reporter follows the other ticket.
--   4. A breached response deadline no longer moves when the SLA is re-timed,
--      so the recorded breach and its deadline always agree.
--
-- As before, the rules sit in triggers so they hold however a row changes.

-- ---------------------------------------------------------------------------
-- New columns
-- ---------------------------------------------------------------------------

create type public.ticket_resolution_type as enum ('code_change', 'data_fix', 'not_related');

alter table public.tickets
  add column resolution_type public.ticket_resolution_type,
  -- Set on a duplicate: the ticket it was merged into. Kept one level deep.
  add column merged_into_id bigint references public.tickets on delete set null,
  -- Only a finished ticket has a fix type, and "not related" means it was
  -- closed without a fix, so it never fits a resolved ticket.
  add constraint fix_type_only_when_finished check (resolution_type is null or status in ('resolved', 'closed')),
  add constraint not_related_only_when_closed check (resolution_type is distinct from 'not_related' or status = 'closed');

create index tickets_merged_into_id_idx on public.tickets (merged_into_id) where merged_into_id is not null;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Whether the current user reported a ticket that was merged into this one.
-- Such a reporter follows the merged ticket, like TicketPolicy::view() in
-- Laravel. security definer: a tickets policy must not query tickets itself.
create function private.reported_duplicate_of(p_ticket_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tickets
    where merged_into_id = p_ticket_id and reporter_id = auth.uid()
  );
$$;

-- Timeline entries clients may see. Staff's internal reshuffling (priority,
-- assignee, SLA warnings) stays hidden from them.
create function private.client_visible_activity(p_type text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_type in (
    'created', 'status_changed', 'project_changed', 'category_changed', 'auto_closed',
    'merged_into', 'merged_from', 'unmerged', 'duplicate_removed'
  );
$$;

-- The same rule as the tickets select policies, for security definer
-- functions that cannot rely on RLS.
create function private.can_see_ticket(p_ticket_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tickets t
    where t.id = p_ticket_id
      and (
        private.is_staff()
        or (
          t.company_id = private.user_company_id()
          and (private.is_client_admin() or t.reporter_id = auth.uid() or private.reported_duplicate_of(t.id))
        )
      )
  );
$$;

-- Clients who follow a ticket: its reporter and the reporters of duplicates
-- merged into it (Laravel's clientWatchers()).
create function private.client_watchers(p_ticket public.tickets)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select array_agg(distinct id) from (
    select p_ticket.reporter_id as id
    union
    select reporter_id from public.tickets where merged_into_id = p_ticket.id
  ) watchers;
$$;

-- ---------------------------------------------------------------------------
-- Access rules
-- ---------------------------------------------------------------------------

create policy "Clients see tickets their reports were merged into"
  on public.tickets for select to authenticated
  using (company_id = private.user_company_id() and private.reported_duplicate_of(id));

drop policy "See the timeline of visible tickets" on public.ticket_activities;
create policy "See the timeline of visible tickets"
  on public.ticket_activities for select to authenticated
  using (
    exists (select 1 from public.tickets where id = ticket_id)
    and (private.is_staff() or private.client_visible_activity(type))
  );

-- Staff may now also set the fix type and correct the system and type.
-- merged_into_id is not on the list: merging goes through merge_ticket().
grant update (resolution_type, project_id, category) on public.tickets to authenticated;

-- ---------------------------------------------------------------------------
-- Ticket changes: checks, fix type, merged tickets
-- ---------------------------------------------------------------------------

create or replace function public.before_ticket_update()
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

  -- A merged duplicate is frozen: its work happens on the other ticket. Only
  -- people are stopped; scheduled jobs (auto-close) may still move it on.
  if private.is_staff() and old.merged_into_id is not null and new.merged_into_id is not null
     and (new.status, new.priority, new.assignee_id, new.project_id, new.category, new.resolution_type)
         is distinct from (old.status, old.priority, old.assignee_id, old.project_id, old.category, old.resolution_type) then
    raise exception 'This ticket is merged. Unmerge it first.' using errcode = 'check_violation';
  end if;

  -- Corrections stay within the client: company_id never changes after creation.
  if new.project_id is distinct from old.project_id and not exists (
       select 1 from public.projects
       where id = new.project_id and company_id = old.company_id and is_active
     ) then
    raise exception 'A ticket can only be moved to an active system of the same client.' using errcode = 'check_violation';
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

    -- Staff must say how the ticket was dealt with. Closing a ticket that was
    -- already resolved keeps its fix type. Clients confirming a fix and the
    -- auto-close job are not asked.
    if private.is_staff() then
      if new.status = 'resolved' and coalesce(new.resolution_type::text, '') not in ('code_change', 'data_fix') then
        raise exception 'Choose how this ticket was dealt with before marking it Resolved.' using errcode = 'check_violation';
      elsif new.status = 'closed' and new.resolution_type is null then
        raise exception 'Choose how this ticket was dealt with before marking it Closed.' using errcode = 'check_violation';
      end if;
    end if;
  end if;

  -- Only a finished ticket keeps a fix type.
  if new.status not in ('resolved', 'closed') then
    new.resolution_type := null;
  end if;

  return new;
end;
$$;

-- The timeline writer, now also recording the fix type, corrections, and
-- staying quiet about the status change a merge makes (merge_ticket() logs
-- "merged into" instead).
create or replace function public.log_ticket_changes()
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
    if coalesce(current_setting('app.auto_close', true), '') = 'on' then
      insert into public.ticket_activities (ticket_id, type) values (new.id, 'auto_closed');
    elsif coalesce(current_setting('app.merging', true), '') <> 'on' then
      insert into public.ticket_activities (ticket_id, user_id, type, properties)
      values (new.id, auth.uid(), 'status_changed', jsonb_strip_nulls(jsonb_build_object(
        'from', old.status,
        'to', new.status,
        'resolution_type', case when new.status in ('resolved', 'closed') then new.resolution_type end
      )));
    end if;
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

  -- Names are kept so the entry still reads correctly after a system is
  -- renamed or deleted.
  if new.project_id is distinct from old.project_id then
    insert into public.ticket_activities (ticket_id, user_id, type, properties)
    values (new.id, auth.uid(), 'project_changed', jsonb_build_object(
      'from', old.project_id,
      'from_name', (select name from public.projects where id = old.project_id),
      'to', new.project_id,
      'to_name', (select name from public.projects where id = new.project_id)
    ));
  end if;

  if new.category is distinct from old.category then
    insert into public.ticket_activities (ticket_id, user_id, type, properties)
    values (new.id, auth.uid(), 'category_changed', jsonb_build_object('from', old.category, 'to', new.category));
  end if;

  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- SLA: a breached response deadline stays put
-- ---------------------------------------------------------------------------
-- Same as step 6, with two changes: the response deadline is only moved while
-- it has not been breached, and closing a duplicate by merging it does not
-- count as finishing late.

create or replace function public.ticket_sla()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_running boolean := new.status in ('open', 'acknowledged', 'in_progress', 'reopened');
  was_running boolean;
  recalculate boolean := tg_op = 'INSERT';
  new_response_due timestamptz;
begin
  if tg_op = 'INSERT' then
    if not is_running then
      new.paused_at := now();
    end if;
  else
    was_running := old.status in ('open', 'acknowledged', 'in_progress', 'reopened');

    if new.priority is distinct from old.priority then
      recalculate := true;
    end if;

    if new.status is distinct from old.status then
      -- Staff moving the ticket on counts as the first response.
      if private.is_staff() then
        new.first_responded_at := coalesce(new.first_responded_at, now());
      end if;

      if not was_running and is_running and new.paused_at is not null then
        -- Back to work: credit the pause and push the deadlines back.
        new.paused_minutes := new.paused_minutes + floor(extract(epoch from now() - new.paused_at) / 60)::int;
        new.paused_business_minutes := new.paused_business_minutes + (private.business_seconds(new.paused_at, now()) / 60)::int;
        new.paused_at := null;
        recalculate := true;
      elsif was_running and not is_running then
        new.paused_at := now();
      end if;
    end if;
  end if;

  if recalculate then
    select d.response_due_at, d.resolution_due_at
    into new_response_due, new.resolution_due_at
    from private.sla_due_dates(new.priority, new.created_at, new.paused_minutes, new.paused_business_minutes) d;

    if new.response_breached_at is null then
      new.response_due_at := new_response_due;
    end if;
  end if;

  -- Finishing late counts as a breach even if the scheduled check missed it.
  if new.status in ('resolved', 'closed') and new.resolution_breached_at is null
     and coalesce(current_setting('app.merging', true), '') <> 'on'
     and coalesce(new.resolved_at, now()) > new.resolution_due_at then
    new.resolution_breached_at := now();
  end if;

  return new;
end;
$$;

create or replace function private.recalculate_open_due_dates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('app.keep_updated_at', 'on', true);

  update public.tickets t
  set (response_due_at, resolution_due_at) = (
    select
      case when t.response_breached_at is null then d.response_due_at else t.response_due_at end,
      d.resolution_due_at
    from private.sla_due_dates(t.priority, t.created_at, t.paused_minutes, t.paused_business_minutes) d
  )
  where t.status not in ('resolved', 'closed') and t.resolution_breached_at is null;

  perform set_config('app.keep_updated_at', 'off', true);
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Emails follow merged tickets
-- ---------------------------------------------------------------------------
-- Same as step 8, except that client emails go to every client watcher (so
-- the reporter of a merged duplicate hears about the ticket they follow now),
-- the status email carries the fix type, and a merge sends "ticket merged"
-- (from merge_ticket()) instead of a status email.

create or replace function public.notify_ticket_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_is_client boolean := private.user_role() = 'client';
begin
  if tg_op = 'INSERT' then
    perform private.notify(
      (select array_agg(id) from public.profiles where role = 'admin'),
      'ticket_created',
      private.ticket_email_data(new) || jsonb_build_object(
        'reporter', (select name from public.profiles where id = new.reporter_id),
        'response_due_at', new.response_due_at
      )
    );
    return null;
  end if;

  if new.assignee_id is distinct from old.assignee_id and new.assignee_id is not null then
    perform private.notify(
      array[new.assignee_id],
      'ticket_assigned',
      private.ticket_email_data(new) || jsonb_build_object('resolution_due_at', new.resolution_due_at)
    );
  end if;

  -- Auto-close (step 7) closes quietly; a merge sends its own email.
  if new.status is distinct from old.status
     and coalesce(current_setting('app.auto_close', true), '') <> 'on'
     and coalesce(current_setting('app.merging', true), '') <> 'on' then
    perform private.notify(
      case when actor_is_client then private.staff_on_ticket(new) else private.client_watchers(new) end,
      'status_changed',
      private.ticket_email_data(new) || jsonb_build_object(
        'from', old.status,
        'to', new.status,
        'for_client', not actor_is_client,
        'resolution_type', new.resolution_type
      )
    );
  end if;

  return null;
end;
$$;

create or replace function public.notify_ticket_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ticket public.tickets;
  author_is_client boolean := (select role from public.profiles where id = new.user_id) = 'client';
  -- Work logs have no is_internal column, and `new.is_internal` would fail on
  -- them even inside an AND, so read it through jsonb (missing = null = false).
  internal boolean := coalesce((to_jsonb(new) ->> 'is_internal')::boolean, false);
begin
  select * into ticket from public.tickets where id = new.ticket_id;

  if tg_table_name = 'ticket_work_logs' then
    perform private.notify(
      private.client_watchers(ticket),
      'new_work_log',
      -- Work logs are HTML; the email gets plain text, cut to 500 characters.
      private.ticket_email_data(ticket) || jsonb_build_object(
        'author', (select name from public.profiles where id = new.user_id),
        'excerpt', left(trim(regexp_replace(regexp_replace(new.body, '<(br|/p|/li|/h[1-6])[^>]*>', E'\n', 'gi'), '<[^>]+>', '', 'g')), 500)
      )
    );
  else
    perform private.notify(
      case when author_is_client or internal then private.staff_on_ticket(ticket) else private.client_watchers(ticket) end,
      'new_comment',
      private.ticket_email_data(ticket) || jsonb_build_object(
        'author', (select name from public.profiles where id = new.user_id),
        'internal', internal,
        'from_client', author_is_client,
        'excerpt', left(new.body, 500)
      )
    );
  end if;

  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Client: confirm the fix, or reopen (step 4), now also for the reporter of a
-- duplicate merged into the ticket
-- ---------------------------------------------------------------------------

create or replace function public.respond_to_resolution(p_ticket_id bigint, p_accept boolean, p_message text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  ticket public.tickets;
begin
  select * into ticket from public.tickets where id = p_ticket_id for update;

  if not found or private.user_role() is distinct from 'client' or not private.can_see_ticket(p_ticket_id) then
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

-- ---------------------------------------------------------------------------
-- Merge and unmerge
-- ---------------------------------------------------------------------------
-- Database functions the ticket page calls with supabase.rpc(). They run as
-- security definer to write merged_into_id, which no user may set directly,
-- so they check the caller and every rule themselves.

create function public.merge_ticket(p_ticket_id bigint, p_into_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  duplicate public.tickets;
  target public.tickets;
begin
  if not private.is_staff() then
    raise exception 'Only staff can merge tickets.' using errcode = 'insufficient_privilege';
  end if;

  -- Lock both, in id order, so two merges at once cannot deadlock.
  perform 1 from public.tickets where id in (p_ticket_id, p_into_id) order by id for update;
  select * into duplicate from public.tickets where id = p_ticket_id;
  select * into target from public.tickets where id = p_into_id;

  if duplicate.id is null then
    raise exception 'Ticket not found.' using errcode = 'no_data_found';
  elsif target.id is null then
    raise exception 'That ticket no longer exists.' using errcode = 'no_data_found';
  elsif duplicate.id = target.id then
    raise exception 'A ticket cannot be merged into itself.' using errcode = 'check_violation';
  elsif duplicate.merged_into_id is not null then
    raise exception 'This ticket is already merged into %.',
      (select reference from public.tickets where id = duplicate.merged_into_id) using errcode = 'check_violation';
  elsif target.merged_into_id is not null then
    raise exception '% was itself merged into %. Merge into % instead.',
      target.reference,
      (select reference from public.tickets where id = target.merged_into_id),
      (select reference from public.tickets where id = target.merged_into_id) using errcode = 'check_violation';
  elsif duplicate.company_id <> target.company_id then
    raise exception 'Tickets can only be merged within the same client.' using errcode = 'check_violation';
  elsif target.status = 'closed' then
    raise exception '% is closed. Reopen it first, or merge into an open ticket.', target.reference using errcode = 'check_violation';
  end if;

  perform set_config('app.merging', 'on', true);

  -- Keep it one level deep: earlier duplicates of this ticket follow it.
  update public.tickets set merged_into_id = target.id where merged_into_id = duplicate.id;

  -- The duplicate closes with its clock stopped. No work happens on it, so
  -- its fix type is "not related"; the other ticket carries the fix.
  update public.tickets
  set
    merged_into_id = target.id,
    status = case when status in ('resolved', 'closed') then status else 'closed' end,
    resolution_type = case when status in ('resolved', 'closed') then resolution_type else 'not_related' end
  where id = duplicate.id;

  -- Touch the target so it rises in "recently updated".
  update public.tickets set updated_at = now() where id = target.id;

  perform set_config('app.merging', 'off', true);

  insert into public.ticket_activities (ticket_id, user_id, type, properties) values
    (duplicate.id, auth.uid(), 'merged_into', jsonb_build_object('reference', target.reference)),
    (target.id, auth.uid(), 'merged_from', jsonb_build_object('reference', duplicate.reference));

  perform private.notify(
    array[duplicate.reporter_id],
    'ticket_merged',
    private.ticket_email_data(duplicate) || jsonb_build_object('into_reference', target.reference, 'into_title', target.title)
  );
end;
$$;

-- Undo a merge: the ticket reopens and its SLA clock resumes.
create function public.unmerge_ticket(p_ticket_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  duplicate public.tickets;
  target_reference text;
begin
  if not private.is_staff() then
    raise exception 'Only staff can unmerge tickets.' using errcode = 'insufficient_privilege';
  end if;

  select * into duplicate from public.tickets where id = p_ticket_id for update;

  if duplicate.merged_into_id is null then
    return;
  end if;

  select reference into target_reference from public.tickets where id = duplicate.merged_into_id;

  insert into public.ticket_activities (ticket_id, user_id, type, properties) values
    (duplicate.id, auth.uid(), 'unmerged', jsonb_build_object('reference', target_reference)),
    (duplicate.merged_into_id, auth.uid(), 'duplicate_removed', jsonb_build_object('reference', duplicate.reference));

  -- One update, so the "merged tickets are frozen" check does not apply. The
  -- status change is logged, timed and emailed like any other.
  update public.tickets set merged_into_id = null, status = 'open' where id = duplicate.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------

revoke execute on function public.merge_ticket, public.unmerge_ticket from public, anon;
grant execute on function public.merge_ticket, public.unmerge_ticket to authenticated;

revoke execute on function private.can_see_ticket, private.client_watchers from public, anon, authenticated;
-- reported_duplicate_of() and client_visible_activity() are used inside
-- policies, which run as the logged-in user, so they stay executable.
revoke execute on function private.reported_duplicate_of, private.client_visible_activity from public, anon;
grant execute on function private.reported_duplicate_of, private.client_visible_activity to authenticated;
