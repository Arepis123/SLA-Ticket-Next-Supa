-- Makes a stopped email sender visible on the Jobs page.
--
-- Found when the local Edge Functions container did not come back after a
-- Docker restart: the send-emails job still reported "succeeded" every
-- minute (it only asks the function to send, through pg_net, and does not
-- wait for the answer), so nothing looked wrong while emails piled up.
-- The page now also gets how long the oldest email has been waiting and
-- what the function last answered.

create or replace function public.scheduled_job_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Only admins can see the scheduled jobs.' using errcode = 'insufficient_privilege';
  end if;

  return jsonb_build_object(
    'jobs', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', j.jobname,
        'schedule', j.schedule,
        'active', j.active,
        'last_run_at', last.start_time,
        'last_status', last.status,
        'last_message', left(last.return_message, 200),
        'failures_24h', (
          select count(*) from cron.job_run_details d
          where d.jobid = j.jobid and d.status = 'failed' and d.start_time > now() - interval '24 hours'
        )
      ) order by j.jobid), '[]')
      from cron.job j
      left join lateral (
        select d.start_time, d.status, d.return_message
        from cron.job_run_details d
        where d.jobid = j.jobid
        order by d.runid desc
        limit 1
      ) last on true
    ),
    'outbox', jsonb_build_object(
      'waiting', (select count(*) from public.email_outbox where sent_at is null and attempts < 5),
      'failed', (select count(*) from public.email_outbox where sent_at is null and attempts >= 5),
      'sent_24h', (select count(*) from public.email_outbox where sent_at > now() - interval '24 hours'),
      'oldest_waiting_at', (select min(created_at) from public.email_outbox where sent_at is null and attempts < 5),
      'recent', (
        select coalesce(jsonb_agg(e order by e.id desc), '[]')
        from (
          select id, to_email, template, created_at, sent_at, attempts, left(last_error, 200) as last_error
          from public.email_outbox
          order by id desc
          limit 15
        ) e
      )
    ),
    -- What the send-emails function answered last time pg_net called it.
    'sender_last_response', (
      select jsonb_build_object(
        'at', r.created,
        'status_code', r.status_code,
        'error', left(coalesce(r.error_msg, case when r.status_code >= 400 then r.content::text end), 200)
      )
      from net._http_response r
      order by r.id desc
      limit 1
    ),
    'reminders', (
      select coalesce(jsonb_agg(jsonb_build_object('slot', slot, 'clients_emailed', clients_emailed) order by slot desc), '[]')
      from (select * from private.reminder_runs order by slot desc limit 5) r
    ),
    'email_sender_configured', (
      select count(*) = 2 from vault.decrypted_secrets where name in ('functions_url', 'cron_secret')
    )
  );
end;
$$;
