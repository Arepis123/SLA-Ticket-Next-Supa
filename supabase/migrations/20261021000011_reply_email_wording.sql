-- Reply emails to staff said "New reply on your ticket", which was Laravel's
-- wording but wrong for staff: it is the client's ticket, not theirs. The
-- email now knows whether a client wrote it, so staff see "New reply from …".
--
-- A new migration rather than an edit to the previous one: that one has
-- already run, and databases that ran it would never pick up the change.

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
        'from_client', author_is_client,
        'excerpt', left(new.body, 500)
      )
    );
  end if;

  return null;
end;
$$;
