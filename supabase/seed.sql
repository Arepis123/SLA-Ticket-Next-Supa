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

update public.tickets set resolved_at = now() - interval '1 day' where status = 'resolved';

-- Where pg_cron sends "please send the emails" (inside Docker's network the
-- API gateway is called kong), and the secret it proves itself with. Must
-- match CRON_SECRET in supabase/.env. The live system gets its own values;
-- see README "Scheduled jobs and emails".
select vault.create_secret('http://kong:8000/functions/v1', 'functions_url', 'Edge Functions base URL, as seen from the database');
select vault.create_secret('local-dev-cron-secret', 'cron_secret', 'Shared secret for the send-emails function');
