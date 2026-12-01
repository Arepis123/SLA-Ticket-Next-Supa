-- Sample data for local development only. Runs on `npx supabase db reset`.
-- Every account's password is: password

-- Creates a confirmed email/password login and its profile, the same two
-- rows the "New user" admin page creates. "profile" holds role, company_id
-- and is_client_admin.
create function pg_temp.create_login(
  login_email text,
  display_name text,
  profile jsonb
) returns void
language plpgsql
as $$
declare
  new_id uuid := gen_random_uuid();
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new
  ) values (
    '00000000-0000-0000-0000-000000000000', new_id, 'authenticated', 'authenticated',
    login_email, extensions.crypt('password', extensions.gen_salt('bf')), now(),
    '{"provider": "email", "providers": ["email"]}'::jsonb,
    jsonb_build_object('name', display_name), now(), now(),
    '', '', '', ''
  );

  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  values (
    gen_random_uuid(), new_id, new_id::text, 'email',
    jsonb_build_object('sub', new_id::text, 'email', login_email, 'email_verified', true),
    now(), now(), now()
  );

  insert into public.profiles (id, name, email, role, company_id, is_client_admin)
  values (
    new_id, display_name, login_email,
    (profile ->> 'role')::public.user_role,
    (profile ->> 'company_id')::bigint,
    coalesce((profile ->> 'is_client_admin')::boolean, false)
  );
end;
$$;

insert into public.companies (name, email, contact_person) values
  ('Acme Retail Sdn Bhd', 'it@acme.test', 'Aisyah Rahman'),
  ('Borneo Logistics', 'support@borneo.test', 'Daniel Lee');

insert into public.projects (company_id, name, code, url)
select id, 'Point of Sale', 'POS', 'https://pos.acme.test' from public.companies where name = 'Acme Retail Sdn Bhd'
union all
select id, 'Customer Portal', 'PORTAL', 'https://portal.acme.test' from public.companies where name = 'Acme Retail Sdn Bhd'
union all
select id, 'Fleet Tracker', 'FLEET', null from public.companies where name = 'Borneo Logistics';

select pg_temp.create_login('admin@example.test', 'Admin User', '{"role": "admin"}');
select pg_temp.create_login('staff@example.test', 'Support Engineer', '{"role": "internal"}');

select pg_temp.create_login('aisyah@acme.test', 'Aisyah Rahman',
  jsonb_build_object('role', 'client', 'is_client_admin', true,
    'company_id', (select id from public.companies where name = 'Acme Retail Sdn Bhd')));

select pg_temp.create_login('farid@acme.test', 'Farid Hassan',
  jsonb_build_object('role', 'client',
    'company_id', (select id from public.companies where name = 'Acme Retail Sdn Bhd')));

select pg_temp.create_login('daniel@borneo.test', 'Daniel Lee',
  jsonb_build_object('role', 'client',
    'company_id', (select id from public.companies where name = 'Borneo Logistics')));

-- A second support engineer, so assignees, "seen by" and the reports have
-- more than one person.
select pg_temp.create_login('nurul@example.test', 'Nurul Izzah', '{"role": "internal"}');

-- The triggers email people about every row below. Mute everyone while
-- seeding (queue_email() skips muted templates) and unmute at the end, so
-- Mailpit is not flooded with emails about made-up tickets.
update public.profiles
set muted_emails = array['ticket_created', 'ticket_assigned', 'status_changed', 'new_comment',
                         'new_work_log', 'ticket_merged', 'sla_alert', 'client_reminder'];

-- Sample tickets. reporter_id and assignee_id are looked up by email; the
-- trigger fills in company_id and the reference.
insert into public.tickets (project_id, reporter_id, assignee_id, title, description, steps_to_reproduce, category, priority, status, created_at)
select
  (select id from public.projects where code = t.system),
  (select id from public.profiles where email = t.reporter),
  (select id from public.profiles where email = t.assignee),
  t.title, t.description, t.steps, t.category::public.ticket_category, t.priority::public.ticket_priority,
  t.status::public.ticket_status, now() - t.age
from (values
  ('POS', 'farid@acme.test', 'staff@example.test', 'Receipt printer prints blank pages',
   'Since this morning every receipt comes out blank at the Mid Valley outlet. Card payments still go through.',
   E'1. Make any sale\n2. Choose "Print receipt"\n3. A blank page comes out',
   'bug', 'critical', 'in_progress', interval '3 hours'),
  ('POS', 'farid@acme.test', null, 'Discount codes not applied to bundles',
   'Codes work on single items but bundles always show the full price.', null,
   'bug', 'medium', 'open', interval '1 day'),
  ('PORTAL', 'aisyah@acme.test', 'staff@example.test', 'Customers cannot reset their password',
   'The reset email never arrives for Gmail addresses.', null,
   'access', 'high', 'pending_client', interval '2 days'),
  ('PORTAL', 'aisyah@acme.test', 'staff@example.test', 'Order history loads very slowly',
   'Takes about 20 seconds for customers with many orders.', null,
   'performance', 'low', 'resolved', interval '6 days'),
  ('FLEET', 'daniel@borneo.test', null, 'Truck locations stuck on yesterday',
   'The map shows every truck where it was yesterday evening.', null,
   'data_issue', 'high', 'open', interval '5 hours')
) as t(system, reporter, assignee, title, description, steps, category, priority, status, age);

-- The resolved ticket was fixed yesterday with a code change; its clock
-- stopped then, not when the seed ran.
update public.tickets
set resolved_at = now() - interval '1 day', paused_at = now() - interval '1 day', resolution_type = 'code_change',
    first_responded_at = created_at + interval '1 day'
where status = 'resolved';

-- The pending ticket has been waiting on the client since the team asked a
-- question, three hours after it was opened.
update public.tickets
set paused_at = created_at + interval '3 hours', first_responded_at = created_at + interval '2 hours'
where status = 'pending_client';

-- ===========================================================================
-- More sample data, so every screen has something to show: the 12-week
-- heatmap and reports, fix types, a merged duplicate, a corrected system and
-- type, a conversation with internal notes and work logs, "seen by",
-- unread work log entries and saved views.
-- ===========================================================================

-- Backdated history should keep the timestamps written here.
select set_config('app.keep_updated_at', 'on', false);

create function pg_temp.ticket(ticket_title text) returns public.tickets
language sql stable as $$ select * from public.tickets where title = ticket_title $$;

create function pg_temp.person(login_email text) returns uuid
language sql stable as $$ select id from public.profiles where email = login_email $$;

-- A reply or internal note, `after` the ticket was opened.
create function pg_temp.say(ticket_title text, author text, message text, after interval, internal boolean default false)
returns void language sql as $$
  insert into public.ticket_comments (ticket_id, user_id, body, is_internal, created_at)
  values ((pg_temp.ticket(ticket_title)).id, pg_temp.person(author), message, internal, (pg_temp.ticket(ticket_title)).created_at + after);
$$;

create function pg_temp.log_work(ticket_title text, author text, html text, after interval)
returns void language sql as $$
  insert into public.ticket_work_logs (ticket_id, user_id, body, created_at)
  values ((pg_temp.ticket(ticket_title)).id, pg_temp.person(author), html, (pg_temp.ticket(ticket_title)).created_at + after);
$$;

-- A timeline entry. Written directly because the history happened "before"
-- the seed; changing the rows now would timestamp everything at now().
create function pg_temp.happened(ticket_title text, actor text, activity text, props jsonb, after interval)
returns void language sql as $$
  insert into public.ticket_activities (ticket_id, user_id, type, properties, created_at)
  values ((pg_temp.ticket(ticket_title)).id, pg_temp.person(actor), activity, props, (pg_temp.ticket(ticket_title)).created_at + after);
$$;

-- ---------------------------------------------------------------------------
-- Current tickets
-- ---------------------------------------------------------------------------

insert into public.tickets (project_id, reporter_id, assignee_id, title, description, steps_to_reproduce, category, priority, status, created_at)
select
  (select id from public.projects where code = t.system),
  pg_temp.person(t.reporter),
  pg_temp.person(t.assignee),
  t.title, t.description, t.steps, t.category::public.ticket_category, t.priority::public.ticket_priority,
  t.status::public.ticket_status, now() - t.age
from (values
  -- No response yet and past its first-response target: shows as breached.
  ('PORTAL', 'farid@acme.test', null, 'Payment gateway times out at checkout',
   'Customers get "Request timed out" after pressing Pay. About half of the orders this morning failed.',
   E'1. Add any item to the cart\n2. Check out with FPX\n3. Press Pay',
   'error', 'critical', 'open', interval '2 days'),
  -- Filed under the wrong system and type; staff corrected both.
  ('POS', 'aisyah@acme.test', 'staff@example.test', 'Loyalty points not added after purchase',
   'Members are not getting points for purchases made at the counter since Monday.', null,
   'data_issue', 'medium', 'acknowledged', interval '26 hours'),
  ('FLEET', 'daniel@borneo.test', 'nurul@example.test', 'Driver app crashes on login',
   'The Android driver app closes as soon as a driver taps Log in. iPhones are fine.',
   E'1. Open the driver app on Android 14\n2. Enter a valid login\n3. Tap Log in',
   'error', 'high', 'resolved', interval '4 days'),
  ('FLEET', 'daniel@borneo.test', 'staff@example.test', 'Delivery ETA shows the wrong timezone',
   'ETAs in the customer SMS are eight hours early.', null,
   'bug', 'medium', 'in_progress', interval '20 hours'),
  -- The same problem as "Receipt printer prints blank pages", reported by a colleague.
  ('POS', 'aisyah@acme.test', null, 'Receipts come out empty at Sunway outlet',
   'Our Sunway counter prints empty receipts too. Started around the same time as Mid Valley.', null,
   'bug', 'critical', 'open', interval '2 hours')
) as t(system, reporter, assignee, title, description, steps, category, priority, status, age);

-- Resolved with a code change, waiting for Daniel to confirm.
update public.tickets
set resolved_at = now() - interval '6 hours', paused_at = now() - interval '6 hours',
    first_responded_at = created_at + interval '1 hour', resolution_type = 'code_change'
where title = 'Driver app crashes on login';

update public.tickets set first_responded_at = created_at + interval '30 minutes'
where title in ('Loyalty points not added after purchase', 'Delivery ETA shows the wrong timezone');

-- Merge the duplicate into the original: it closes as "not related", its
-- clock stops, and its reporter follows the original from now on. With
-- app.merging on, the triggers log "merged into" (below) instead of a status
-- change, as merge_ticket() does. The second update backdates the times the
-- triggers set to now().
select set_config('app.merging', 'on', false);
update public.tickets
set merged_into_id = (pg_temp.ticket('Receipt printer prints blank pages')).id,
    status = 'closed', resolution_type = 'not_related'
where title = 'Receipts come out empty at Sunway outlet';
select set_config('app.merging', 'off', false);

update public.tickets
set first_responded_at = created_at + interval '40 minutes', resolved_at = created_at + interval '40 minutes',
    closed_at = created_at + interval '40 minutes', paused_at = created_at + interval '40 minutes'
where title = 'Receipts come out empty at Sunway outlet';

-- ---------------------------------------------------------------------------
-- Twelve weeks of finished tickets, for the heatmap, the reports and the
-- dashboard's compliance figure. Hours are counted from when each was opened.
-- ---------------------------------------------------------------------------

create temporary table history (
  system text, reporter text, assignee text, title text, category text, priority text,
  fix text, days_ago int, respond_hours int, resolve_hours int
);

insert into history values
  ('POS',    'farid@acme.test',    'staff@example.test', 'Cash drawer does not open after sale',        'bug',         'high',     'code_change', 80, 1, 20),
  ('POS',    'aisyah@acme.test',   'nurul@example.test', 'Daily sales report total is off by one day',  'data_issue',  'medium',   'data_fix',    76, 3, 40),
  ('PORTAL', 'farid@acme.test',    'staff@example.test', 'Profile photo upload fails for PNG',          'bug',         'low',      'code_change', 71, 6, 90),
  ('FLEET',  'daniel@borneo.test', 'nurul@example.test', 'Geofence alerts fire twice',                  'bug',         'medium',   'code_change', 69, 2, 30),
  ('PORTAL', 'aisyah@acme.test',   'staff@example.test', 'Customer cannot see invoices from 2025',      'data_issue',  'high',     'data_fix',    64, 1, 9),
  ('POS',    'farid@acme.test',    'nurul@example.test', 'Barcode scanner ignores the last digit',      'bug',         'critical', 'code_change', 60, 1, 6),
  ('FLEET',  'daniel@borneo.test', 'staff@example.test', 'Fuel report shows litres as gallons',         'bug',         'low',      'code_change', 57, 8, 70),
  ('PORTAL', 'farid@acme.test',    'nurul@example.test', 'Login page slow during lunch hour',           'performance', 'medium',   'code_change', 53, 2, 50),
  ('POS',    'aisyah@acme.test',   'staff@example.test', 'Staff discount applied twice',                'bug',         'high',     'data_fix',    50, 1, 12),
  ('FLEET',  'daniel@borneo.test', 'nurul@example.test', 'Cannot add a new driver',                     'access',      'high',     'data_fix',    46, 2, 8),
  ('PORTAL', 'aisyah@acme.test',   'staff@example.test', 'Asking for a dark mode',                      'other',       'low',      'not_related', 43, 4, 10),
  ('POS',    'farid@acme.test',    'staff@example.test', 'Price change not showing at the till',        'data_issue',  'medium',   'data_fix',    39, 10, 26),
  ('FLEET',  'daniel@borneo.test', 'nurul@example.test', 'Map tiles load blank on Safari',              'bug',         'medium',   'code_change', 36, 2, 44),
  ('PORTAL', 'farid@acme.test',    'staff@example.test', 'Order confirmation email has broken link',    'bug',         'high',     'code_change', 32, 1, 30),
  ('POS',    'aisyah@acme.test',   'nurul@example.test', 'Till freezes when printing long receipts',    'performance', 'critical', 'code_change', 29, 1, 5),
  ('PORTAL', 'aisyah@acme.test',   'nurul@example.test', 'Wrong SST amount on tax invoice',             'data_issue',  'high',     'data_fix',    25, 1, 10),
  ('FLEET',  'daniel@borneo.test', 'staff@example.test', 'Trip history missing for 3 March',            'data_issue',  'medium',   'data_fix',    22, 2, 28),
  ('POS',    'aisyah@acme.test',   'staff@example.test', 'Export to Excel drops the notes column',      'bug',         'low',      'not_related', 18, 5, 20),
  ('PORTAL', 'farid@acme.test',    'nurul@example.test', 'Search returns no results for accents',       'bug',         'medium',   'code_change', 15, 2, 36),
  ('FLEET',  'daniel@borneo.test', 'nurul@example.test', 'Password reset link expired immediately',     'access',      'high',     'code_change', 12, 1, 18),
  ('POS',    'farid@acme.test',    'staff@example.test', 'Shift report shows wrong cashier name',       'data_issue',  'low',      'data_fix',     9, 6, 60),
  ('PORTAL', 'aisyah@acme.test',   'staff@example.test', 'Banner image stretched on tablets',           'bug',         'low',      'code_change',  6, 4, 48);

insert into public.tickets (project_id, reporter_id, assignee_id, title, description, category, priority, status, resolution_type, created_at)
select
  (select id from public.projects where code = h.system),
  pg_temp.person(h.reporter), pg_temp.person(h.assignee),
  h.title, h.title || '. Reported by the client; see the work log for what was done.',
  h.category::public.ticket_category, h.priority::public.ticket_priority,
  'closed', h.fix::public.ticket_resolution_type,
  -- Spread over office hours: opened at 09:00–15:00 local time on that day.
  date_trunc('day', now() at time zone 'Asia/Kuala_Lumpur' - make_interval(days => h.days_ago)) at time zone 'Asia/Kuala_Lumpur'
    + make_interval(hours => 9 + h.days_ago % 7)
from history h;

-- Responded, resolved, then confirmed by the client a day later.
update public.tickets t
set first_responded_at = t.created_at + make_interval(hours => h.respond_hours),
    resolved_at = t.created_at + make_interval(hours => h.resolve_hours),
    paused_at = t.created_at + make_interval(hours => h.resolve_hours),
    closed_at = t.created_at + make_interval(hours => h.resolve_hours + 24)
from history h
where t.title = h.title;

select pg_temp.happened(h.title, h.assignee, 'status_changed',
         jsonb_build_object('from', 'open', 'to', 'in_progress'), make_interval(hours => h.respond_hours))
from history h;
select pg_temp.happened(h.title, h.assignee, 'status_changed',
         jsonb_build_object('from', 'in_progress', 'to', case when h.fix = 'not_related' then 'closed' else 'resolved' end, 'resolution_type', h.fix),
         make_interval(hours => h.resolve_hours))
from history h;
select pg_temp.happened(h.title, h.reporter, 'status_changed',
         jsonb_build_object('from', 'resolved', 'to', 'closed'), make_interval(hours => h.resolve_hours + 24))
from history h where h.fix <> 'not_related';

-- ---------------------------------------------------------------------------
-- Conversations, work logs and timelines
-- ---------------------------------------------------------------------------

-- Receipt printer (critical, in progress): the main example ticket.
select pg_temp.happened('Receipt printer prints blank pages', 'staff@example.test', 'assigned', '{"to": "Support Engineer"}', interval '10 minutes');
select pg_temp.happened('Receipt printer prints blank pages', 'staff@example.test', 'status_changed', '{"from": "open", "to": "in_progress"}', interval '12 minutes');
select pg_temp.say('Receipt printer prints blank pages', 'staff@example.test',
  'Thanks Farid, we are on it. Could you tell us the printer model at Mid Valley?', interval '15 minutes');
select pg_temp.say('Receipt printer prints blank pages', 'staff@example.test',
  'Last night''s release changed the receipt template. Suspect the thermal printer driver ignores the new font.', interval '25 minutes', true);
select pg_temp.say('Receipt printer prints blank pages', 'farid@acme.test',
  'It is an Epson TM-T82III. The kitchen printer on the same till works fine.', interval '40 minutes');
select pg_temp.log_work('Receipt printer prints blank pages', 'staff@example.test',
  '<h3>Investigation</h3><p>Reproduced on a TM-T82III in the office. The new template uses an embedded font the printer cannot render, so every line prints empty.</p>', interval '1 hour');
select pg_temp.log_work('Receipt printer prints blank pages', 'staff@example.test',
  '<p>Switched the template back to the printer''s built-in font on the staging till. Receipts print correctly. Deploying to Mid Valley next.</p><ul><li>Template: <code>receipt_v2</code> → built-in font A</li><li>Tested: sale, refund, reprint</li></ul>', interval '150 minutes');

-- The duplicate merged into it.
select pg_temp.happened('Receipts come out empty at Sunway outlet', 'staff@example.test', 'merged_into',
  jsonb_build_object('reference', (pg_temp.ticket('Receipt printer prints blank pages')).reference), interval '40 minutes');
insert into public.ticket_activities (ticket_id, user_id, type, properties, created_at)
values ((pg_temp.ticket('Receipt printer prints blank pages')).id, pg_temp.person('staff@example.test'), 'merged_from',
        jsonb_build_object('reference', (pg_temp.ticket('Receipts come out empty at Sunway outlet')).reference),
        (pg_temp.ticket('Receipts come out empty at Sunway outlet')).created_at + interval '40 minutes');

-- Password reset (pending client): the team asked a question.
select pg_temp.happened('Customers cannot reset their password', 'staff@example.test', 'status_changed', '{"from": "open", "to": "in_progress"}', interval '2 hours');
select pg_temp.say('Customers cannot reset their password', 'staff@example.test',
  'Our mail logs show the emails were accepted by Gmail. Could you ask one affected customer to check their Spam folder and send us the exact address?', interval '3 hours');
select pg_temp.happened('Customers cannot reset their password', 'staff@example.test', 'status_changed', '{"from": "in_progress", "to": "pending_client"}', interval '3 hours');

-- Order history (resolved with a code change, waiting for Aisyah).
select pg_temp.happened('Order history loads very slowly', 'staff@example.test', 'status_changed', '{"from": "open", "to": "in_progress"}', interval '1 day');
select pg_temp.log_work('Order history loads very slowly', 'staff@example.test',
  '<p>Added an index on <code>orders(customer_id, created_at)</code> and paginated the list to 50 orders. Load time for the largest customer went from 21 s to 0.4 s.</p>', interval '4 days');
select pg_temp.say('Order history loads very slowly', 'staff@example.test',
  'This is fixed: order history now loads in under a second. Please check and confirm.', interval '5 days');
select pg_temp.happened('Order history loads very slowly', 'staff@example.test', 'status_changed',
  '{"from": "in_progress", "to": "resolved", "resolution_type": "code_change"}', interval '5 days');

-- Loyalty points: filed under the wrong system and type, then corrected.
select pg_temp.happened('Loyalty points not added after purchase', 'staff@example.test', 'project_changed',
  jsonb_build_object('from', (select id from public.projects where code = 'PORTAL'), 'from_name', 'Customer Portal',
                     'to', (select id from public.projects where code = 'POS'), 'to_name', 'Point of Sale'), interval '25 minutes');
select pg_temp.happened('Loyalty points not added after purchase', 'staff@example.test', 'category_changed',
  '{"from": "bug", "to": "data_issue"}', interval '25 minutes');
select pg_temp.happened('Loyalty points not added after purchase', 'staff@example.test', 'status_changed',
  '{"from": "open", "to": "acknowledged"}', interval '30 minutes');
select pg_temp.say('Loyalty points not added after purchase', 'staff@example.test',
  'We moved this to Point of Sale, where points are awarded. Checking Monday''s sync job now.', interval '30 minutes');

-- Driver app (resolved, code change).
select pg_temp.happened('Driver app crashes on login', 'nurul@example.test', 'status_changed', '{"from": "open", "to": "in_progress"}', interval '1 hour');
select pg_temp.log_work('Driver app crashes on login', 'nurul@example.test',
  '<p>Crash came from the new biometric prompt on Android 14. Released 3.8.1 with a fallback to the PIN screen.</p>', interval '3 days');
select pg_temp.happened('Driver app crashes on login', 'nurul@example.test', 'status_changed',
  '{"from": "in_progress", "to": "resolved", "resolution_type": "code_change"}', interval '90 hours');

-- Delivery ETA (in progress).
select pg_temp.happened('Delivery ETA shows the wrong timezone', 'staff@example.test', 'status_changed', '{"from": "open", "to": "in_progress"}', interval '30 minutes');
select pg_temp.say('Delivery ETA shows the wrong timezone', 'daniel@borneo.test',
  'It also affects the ETA on the tracking page, not only the SMS.', interval '3 hours');

-- ---------------------------------------------------------------------------
-- Seen by, unread work logs, saved views
-- ---------------------------------------------------------------------------

-- Farid has read the team's replies on his ticket and the first work log
-- entry, but not the second: his Work Log tab shows "1 new".
insert into public.ticket_entry_views (ticket_id, user_id, entry_type, entry_id, ticket_status, seen_at)
select c.ticket_id, pg_temp.person('farid@acme.test'), 'comment', c.id, 'in_progress', c.created_at + interval '5 minutes'
from public.ticket_comments c
where c.ticket_id = (pg_temp.ticket('Receipt printer prints blank pages')).id and not c.is_internal and c.user_id <> pg_temp.person('farid@acme.test');

insert into public.ticket_entry_views (ticket_id, user_id, entry_type, entry_id, ticket_status, seen_at)
select l.ticket_id, pg_temp.person('farid@acme.test'), 'work_log', l.id, 'in_progress', l.created_at + interval '10 minutes'
from public.ticket_work_logs l
where l.ticket_id = (pg_temp.ticket('Receipt printer prints blank pages')).id
order by l.created_at
limit 1;

insert into public.ticket_work_log_reads (ticket_id, user_id, last_read_at)
values ((pg_temp.ticket('Receipt printer prints blank pages')).id, pg_temp.person('farid@acme.test'),
        (pg_temp.ticket('Receipt printer prints blank pages')).created_at + interval '70 minutes');

-- The support engineers have seen Farid's reply.
insert into public.ticket_entry_views (ticket_id, user_id, entry_type, entry_id, ticket_status, seen_at)
select c.ticket_id, p.id, 'comment', c.id, 'in_progress', c.created_at + interval '3 minutes'
from public.ticket_comments c, public.profiles p
where c.ticket_id = (pg_temp.ticket('Receipt printer prints blank pages')).id
  and c.user_id = pg_temp.person('farid@acme.test')
  and p.email in ('staff@example.test', 'nurul@example.test');

-- Aisyah read the work log on her resolved ticket.
insert into public.ticket_entry_views (ticket_id, user_id, entry_type, entry_id, ticket_status, seen_at)
select l.ticket_id, pg_temp.person('aisyah@acme.test'), 'work_log', l.id, 'in_progress', l.created_at + interval '2 hours'
from public.ticket_work_logs l
where l.ticket_id = (pg_temp.ticket('Order history loads very slowly')).id;

insert into public.saved_views (user_id, name, filters) values
  (pg_temp.person('staff@example.test'), 'My open queue', '{"assignee": "me", "status": "unresolved"}'),
  (pg_temp.person('staff@example.test'), 'Breached', '{"status": "unresolved", "sla": "breached"}'),
  (pg_temp.person('admin@example.test'), 'Critical, unassigned', '{"priority": "critical", "assignee": "unassigned"}'),
  (pg_temp.person('aisyah@acme.test'), 'Waiting on us', '{"status": "pending_client"}');

-- ---------------------------------------------------------------------------
-- Tidy up
-- ---------------------------------------------------------------------------

-- The "opened" entry is written by a trigger at insert time (now); move it to
-- when each ticket was really opened.
update public.ticket_activities a
set created_at = t.created_at
from public.tickets t
where a.ticket_id = t.id and a.type = 'created';

-- Breaches the history already contains, timed when they happened.
update public.tickets
set response_breached_at = response_due_at
where first_responded_at > response_due_at;

-- Inserting a ticket that is already closed makes the SLA trigger record a
-- breach (it has no resolve time yet), so work it out again from the times.
update public.tickets
set resolution_breached_at = case when resolved_at > resolution_due_at then resolution_due_at end
where status in ('resolved', 'closed');

-- "Last updated" is the latest thing that happened on each ticket.
update public.tickets t
set updated_at = greatest(
  t.created_at,
  (select max(created_at) from public.ticket_activities where ticket_id = t.id),
  (select max(created_at) from public.ticket_comments where ticket_id = t.id),
  (select max(created_at) from public.ticket_work_logs where ticket_id = t.id)
);

select set_config('app.keep_updated_at', 'off', false);

-- Emails back on for everyone.
update public.profiles set muted_emails = '{}';

-- Where pg_cron sends "please send the emails" (inside Docker's network the
-- API gateway is called kong), and the secret it proves itself with. Must
-- match CRON_SECRET in supabase/.env. The live system gets its own values;
-- see README "Scheduled jobs and emails".
select vault.create_secret('http://kong:8000/functions/v1', 'functions_url', 'Edge Functions base URL, as seen from the database');
select vault.create_secret('local-dev-cron-secret', 'cron_secret', 'Shared secret for the send-emails function');
