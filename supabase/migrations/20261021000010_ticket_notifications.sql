-- Step 8: email people when something happens on a ticket.
--
-- Same rules as the Laravel app's notifications. Triggers put the emails in
-- email_outbox (step 7); nobody is emailed about their own action.
--
--   new ticket            -> admins
--   assigned              -> the new assignee
--   client reply          -> staff on the ticket (admins + assignee)
--   staff public reply    -> the reporter
--   internal note         -> staff on the ticket
--   work log entry        -> the reporter
--   status change, staff  -> the reporter
--   status change, client -> staff on the ticket
--
-- Priority changes and auto-close send nothing, as in Laravel.

-- What every ticket email shows at the top.
create function private.ticket_email_data(p_ticket public.tickets)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'reference', p_ticket.reference,
    'title', p_ticket.title,
    'system', (select name from public.projects where id = p_ticket.project_id),
    'company', (select name from public.companies where id = p_ticket.company_id),
    'priority', p_ticket.priority,
    'status', p_ticket.status,
    'actor', (select name from public.profiles where id = auth.uid())
  );
$$;

-- Queue one template to a set of people, skipping whoever did the action
-- and anyone deactivated.
create function private.notify(p_people uuid[], p_template text, p_data jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.queue_email(p.email, p.name, p_template, p_data)
  from public.profiles p
  where p.id = any(p_people)
    and p.is_active
    and p.id is distinct from auth.uid();
$$;

create function private.staff_on_ticket(p_ticket public.tickets)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select array_agg(id) from public.profiles
  where is_active and (role = 'admin' or id = p_ticket.assignee_id);
$$;

-- ---------------------------------------------------------------------------
-- Tickets: created, assigned, status changed
-- ---------------------------------------------------------------------------

create function public.notify_ticket_changes()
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

  -- Auto-close (step 7) closes quietly.
  if new.status is distinct from old.status and coalesce(current_setting('app.auto_close', true), '') <> 'on' then
    perform private.notify(
      case when actor_is_client then private.staff_on_ticket(new) else array[new.reporter_id] end,
      'status_changed',
      private.ticket_email_data(new) || jsonb_build_object('from', old.status, 'to', new.status, 'for_client', not actor_is_client)
    );
  end if;

  return null;
end;
$$;

-- "zz_" so it runs after the timeline trigger: AFTER triggers also go in
-- name order, and the email should describe the change already logged.
create trigger zz_tickets_notify after insert or update of status, assignee_id on public.tickets
  for each row execute function public.notify_ticket_changes();

-- ---------------------------------------------------------------------------
-- Replies, internal notes and work logs
-- ---------------------------------------------------------------------------

create function public.notify_ticket_message()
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
      array[ticket.reporter_id],
      'new_work_log',
      -- Work logs are HTML; the email gets plain text, cut to 500 characters.
      private.ticket_email_data(ticket) || jsonb_build_object(
        'author', (select name from public.profiles where id = new.user_id),
        'excerpt', left(trim(regexp_replace(regexp_replace(new.body, '<(br|/p|/li|/h[1-6])[^>]*>', E'\n', 'gi'), '<[^>]+>', '', 'g')), 500)
      )
    );
  else
    perform private.notify(
      case when author_is_client or internal then private.staff_on_ticket(ticket) else array[ticket.reporter_id] end,
      'new_comment',
      private.ticket_email_data(ticket) || jsonb_build_object(
        'author', (select name from public.profiles where id = new.user_id),
        'internal', internal,
        'excerpt', left(new.body, 500)
      )
    );
  end if;

  return null;
end;
$$;

create trigger zz_ticket_comments_notify after insert on public.ticket_comments
  for each row execute function public.notify_ticket_message();
create trigger zz_ticket_work_logs_notify after insert on public.ticket_work_logs
  for each row execute function public.notify_ticket_message();

-- ---------------------------------------------------------------------------
-- Send straight away instead of at the next minute
-- ---------------------------------------------------------------------------
-- pg_net only sends its request once the transaction commits (and not at all
-- if it rolls back), so this never announces an email that was undone. The
-- every-minute job stays as the safety net and does the retries.

create function public.wake_sender_after_queueing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.wake_email_sender();
  return null;
end;
$$;

create trigger email_outbox_wake_sender after insert on public.email_outbox
  for each statement execute function public.wake_sender_after_queueing();

revoke execute on function
  private.ticket_email_data, private.notify, private.staff_on_ticket
from public, anon, authenticated;
revoke execute on function
  public.notify_ticket_changes, public.notify_ticket_message, public.wake_sender_after_queueing
from public, anon, authenticated;
