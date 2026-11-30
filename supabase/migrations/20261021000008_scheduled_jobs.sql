-- Step 7: scheduled jobs.
--
-- pg_cron is a scheduler that lives inside Postgres: the schedule is stored
-- in the database and the database runs it, so nothing has to be set up on a
-- server (no Plesk task, no cron.php). Every minute it:
--
--   1. checks SLAs: records breaches and "at risk", warns staff
--   2. closes resolved tickets the client never confirmed (after N days)
--   3. at the reminder times, queues the client digest emails
--   4. if emails are waiting, asks the send-emails Edge Function to send them
--
-- Postgres cannot send email itself, so jobs only put messages in an outbox
-- table. The Edge Function (supabase/functions/send-emails) does the sending.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- ---------------------------------------------------------------------------
-- Settings for the jobs
-- ---------------------------------------------------------------------------

alter table public.sla_settings
  -- Resolved tickets the client neither confirms nor reopens close after this
  -- many days. 0 turns it off.
  add column auto_close_days int not null default 7 check (auto_close_days between 0 and 365),
  -- When clients get their digest, in the SLA timezone, on weekdays.
  -- An empty list turns it off.
  add column reminder_times time[] not null default '{08:00,14:00}';

-- So a ticket is only in one digest a day per status (08:00 sends it, 14:00
-- skips it unless the status changed in between).
alter table public.tickets
  add column client_reminded_at timestamptz,
  add column client_reminded_status public.ticket_status;

-- ---------------------------------------------------------------------------
-- The outbox
-- ---------------------------------------------------------------------------
-- One row per email to send. The Edge Function turns `template` + `data`
-- into the actual email, so the wording lives in TypeScript, not SQL.

create table public.email_outbox (
  id bigint generated always as identity primary key,
  to_email text not null,
  to_name text,
  template text not null,
  data jsonb not null default '{}',
  created_at timestamptz not null default now(),
  -- Tried and failed: wait until then before trying again.
  retry_at timestamptz not null default now(),
  attempts int not null default 0,
  last_error text,
  sent_at timestamptz
);

create index email_outbox_unsent_idx on public.email_outbox (retry_at) where sent_at is null;

-- Only the database and the Edge Function (secret key) touch the outbox.
alter table public.email_outbox enable row level security;
revoke all on public.email_outbox from anon, authenticated;

create function private.queue_email(p_to_email text, p_to_name text, p_template text, p_data jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.email_outbox (to_email, to_name, template, data)
  values (p_to_email, p_to_name, p_template, p_data);
$$;

-- Hands the Edge Function a batch to send. "for update skip locked" means two
-- runs at once never get the same email, so nothing is sent twice.
create function public.claim_emails(p_limit int default 20)
returns setof public.email_outbox
language sql
security definer
set search_path = ''
as $$
  update public.email_outbox
  set attempts = attempts + 1,
      -- If the sender dies mid-batch, these come back in 10 minutes.
      retry_at = now() + interval '10 minutes'
  where id in (
    select id from public.email_outbox
    where sent_at is null and retry_at <= now() and attempts < 5
    order by id
    limit p_limit
    for update skip locked
  )
  returning *;
$$;

create function public.finish_email(p_id bigint, p_error text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.email_outbox
  set sent_at = case when p_error is null then now() end,
      last_error = p_error,
      -- Back off: 1, 4, 9, 16 minutes after each failure.
      retry_at = case when p_error is null then retry_at else now() + make_interval(mins => attempts * attempts) end
  where id = p_id;
$$;

-- Only the Edge Function, using the secret key, may claim and finish emails.
revoke execute on function public.claim_emails, public.finish_email from public, anon, authenticated;
grant execute on function public.claim_emails, public.finish_email to service_role;

-- ---------------------------------------------------------------------------
-- 1 + 2. SLA check and auto-close (Laravel's TicketManager::checkSla)
-- ---------------------------------------------------------------------------

-- Staff who should hear about a ticket: its assignee plus every active admin.
create function private.staff_watchers(p_ticket_id bigint)
returns table (email text, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct p.email, p.name
  from public.profiles p
  where p.is_active
    and p.role in ('admin', 'internal')
    and (p.role = 'admin' or p.id = (select assignee_id from public.tickets where id = p_ticket_id));
$$;

create function private.raise_sla_alert(p_ticket public.tickets, p_type text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.ticket_activities (ticket_id, type) values (p_ticket.id, p_type);

  perform private.queue_email(w.email, w.name, 'sla_alert', jsonb_build_object(
    'type', p_type,
    'reference', p_ticket.reference,
    'title', p_ticket.title,
    'priority', p_ticket.priority,
    'response_due_at', p_ticket.response_due_at,
    'resolution_due_at', p_ticket.resolution_due_at
  ))
  from private.staff_watchers(p_ticket.id) w;
end;
$$;

-- Returns what it did, for the job history and for testing.
create function private.check_sla()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  ticket public.tickets;
  stats jsonb := '{"response_breached": 0, "resolution_breached": 0, "at_risk": 0, "auto_closed": 0}';
  threshold int := (select at_risk_threshold from public.sla_settings);
  close_after int := (select auto_close_days from public.sla_settings);
begin
  -- These are not edits by a person: leave updated_at alone.
  perform set_config('app.keep_updated_at', 'on', true);

  -- Only tickets whose clock is running can newly breach.
  for ticket in
    select * from public.tickets
    where status in ('open', 'acknowledged', 'in_progress', 'reopened')
      and (resolution_breached_at is null or (first_responded_at is null and response_breached_at is null))
    for update skip locked
  loop
    if ticket.first_responded_at is null and ticket.response_breached_at is null and ticket.response_due_at < now() then
      update public.tickets set response_breached_at = now() where id = ticket.id;
      perform private.raise_sla_alert(ticket, 'response_breached');
      stats := jsonb_set(stats, '{response_breached}', to_jsonb((stats ->> 'response_breached')::int + 1));
    end if;

    if ticket.resolution_breached_at is null then
      if ticket.resolution_due_at < now() then
        update public.tickets set resolution_breached_at = now() where id = ticket.id;
        perform private.raise_sla_alert(ticket, 'resolution_breached');
        stats := jsonb_set(stats, '{resolution_breached}', to_jsonb((stats ->> 'resolution_breached')::int + 1));
      elsif ticket.at_risk_notified_at is null and public.resolution_progress(ticket) >= threshold then
        update public.tickets set at_risk_notified_at = now() where id = ticket.id;
        perform private.raise_sla_alert(ticket, 'at_risk');
        stats := jsonb_set(stats, '{at_risk}', to_jsonb((stats ->> 'at_risk')::int + 1));
      end if;
    end if;
  end loop;

  if close_after > 0 then
    -- log_ticket_changes() writes "auto_closed" instead of "status_changed"
    -- while this is on, so the timeline says why it closed.
    perform set_config('app.auto_close', 'on', true);

    with closed as (
      update public.tickets
      set status = 'closed'
      where status = 'resolved' and resolved_at <= now() - make_interval(days => close_after)
      returning id
    )
    select jsonb_set(stats, '{auto_closed}', to_jsonb(count(*)::int)) into stats from closed;

    perform set_config('app.auto_close', 'off', true);
  end if;

  perform set_config('app.keep_updated_at', 'off', true);
  return stats;
end;
$$;

-- The timeline writer from step 4, now aware of auto-close.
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
    else
      insert into public.ticket_activities (ticket_id, user_id, type, properties)
      values (new.id, auth.uid(), 'status_changed', jsonb_build_object('from', old.status, 'to', new.status));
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

  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Client reminders (the 08:00 / 14:00 digest from the Laravel app)
-- ---------------------------------------------------------------------------

-- Which reminder times have been handled, so each is sent exactly once even
-- though the job runs every minute.
create table private.reminder_runs (
  slot timestamptz primary key,
  ran_at timestamptz not null default now(),
  clients_emailed int not null default 0
);

-- The reminder time that should be sent now, or null. A time missed by up to
-- two hours (database down, say) is still sent; later than that it is skipped
-- rather than sending the morning digest in the afternoon. Nothing on weekends.
create function private.due_reminder_slot(p_now timestamptz default now())
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  tz text := private.sla_timezone();
  local_now timestamp := p_now at time zone tz;
  slot timestamptz;
begin
  select max((d + t) at time zone tz) into slot
  from unnest((select reminder_times from public.sla_settings)) as t,
       unnest(array[local_now::date, local_now::date - 1]) as d
  where (d + t) at time zone tz <= p_now;

  if slot is null
     or extract(isodow from slot at time zone tz) in (6, 7)
     or p_now - slot > interval '2 hours' then
    return null;
  end if;

  return slot;
end;
$$;

-- Emails each client their tickets waiting on them: pending their reply, or
-- resolved and awaiting confirmation. Client admins get every such ticket of
-- their company, other clients the ones they reported. A ticket is included
-- once a day per status. Returns how many clients were emailed.
create function private.queue_client_reminders()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  tz text := private.sla_timezone();
  start_of_today timestamptz := date_trunc('day', now() at time zone tz) at time zone tz;
  emailed int := 0;
begin
  create temporary table pg_temp.due_tickets on commit drop as
  select t.id, t.company_id, t.reporter_id, t.reference, t.title, t.status, p.name as system
  from public.tickets t
  join public.projects p on p.id = t.project_id
  where t.status in ('pending_client', 'resolved')
    and (t.client_reminded_at is null or t.client_reminded_at < start_of_today or t.client_reminded_status is distinct from t.status);

  with digests as (
    select
      u.email, u.name,
      jsonb_agg(jsonb_build_object('reference', d.reference, 'title', d.title, 'status', d.status, 'system', d.system) order by d.status, d.id) as tickets,
      array_agg(d.id) as ids
    from public.profiles u
    join pg_temp.due_tickets d
      on d.company_id = u.company_id
     and (u.is_client_admin or d.reporter_id = u.id)
    where u.role = 'client' and u.is_active
    group by u.id, u.email, u.name
  ),
  queued as (
    select private.queue_email(email, name, 'client_reminder', jsonb_build_object(
      'tickets', tickets,
      'auto_close_days', (select auto_close_days from public.sla_settings)
    )), ids
    from digests
  )
  select count(*) into emailed from queued;

  -- Remember which tickets went out, and for which status.
  perform set_config('app.keep_updated_at', 'on', true);
  update public.tickets t
  set client_reminded_at = now(), client_reminded_status = t.status
  where t.id in (
    select d.id from pg_temp.due_tickets d
    join public.profiles u
      on u.company_id = d.company_id and (u.is_client_admin or d.reporter_id = u.id)
    where u.role = 'client' and u.is_active
  );
  perform set_config('app.keep_updated_at', 'off', true);

  return emailed;
end;
$$;

-- Runs every minute; only does anything at a reminder time.
create function private.run_due_reminders()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  due_slot timestamptz := private.due_reminder_slot();
  emailed int;
begin
  if due_slot is null then
    return null;
  end if;

  -- Claim the slot first. If it was already claimed, this minute does nothing.
  insert into private.reminder_runs (slot) values (due_slot) on conflict do nothing;
  if not found then
    return null;
  end if;

  emailed := private.queue_client_reminders();
  update private.reminder_runs set clients_emailed = emailed where slot = due_slot;
  return emailed;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Wake the email sender
-- ---------------------------------------------------------------------------
-- pg_net sends a web request from inside Postgres. Where to send it (and the
-- shared secret proving the request comes from here) are kept in Supabase
-- Vault, an encrypted store, so they are not written in this file.

create function private.wake_email_sender()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'functions_url');
  secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret');
begin
  if base_url is null or secret is null then
    raise warning 'Emails are queued but not sent: add functions_url and cron_secret to Vault (see README).';
    return null;
  end if;

  if not exists (select 1 from public.email_outbox where sent_at is null and retry_at <= now() and attempts < 5) then
    return null;
  end if;

  return net.http_post(
    url := base_url || '/send-emails',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
end;
$$;

revoke execute on function
  private.queue_email, private.staff_watchers, private.raise_sla_alert, private.check_sla,
  private.due_reminder_slot, private.queue_client_reminders, private.run_due_reminders, private.wake_email_sender
from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The schedule
-- ---------------------------------------------------------------------------
-- cron.schedule(name, when, what): "* * * * *" is every minute, like the
-- Laravel scheduler's everyMinute(). Scheduling an existing name updates it.

select cron.schedule('sla-check', '* * * * *', 'select private.check_sla()');
select cron.schedule('client-reminders', '* * * * *', 'select private.run_due_reminders()');
select cron.schedule('send-emails', '* * * * *', 'select private.wake_email_sender()');

-- pg_cron and pg_net keep a history; trim it daily so it does not grow forever.
select cron.schedule('clean-job-history', '0 3 * * *', $$
  delete from cron.job_run_details where end_time < now() - interval '7 days';
  delete from public.email_outbox where sent_at < now() - interval '30 days';
$$);
