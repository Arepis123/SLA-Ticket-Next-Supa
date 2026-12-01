-- Table privileges, written out instead of assumed.
--
-- Supabase normally grants every new table in `public` to the API roles
-- (anon, authenticated, service_role), and the earlier migrations were
-- written on that assumption: they only *revoke* what a role must not do
-- (e.g. "revoke update on profiles", then grant update on a few columns).
--
-- A cloud project created with "Automatically expose new tables" turned off
-- skips those default grants. There, logged-in users could not even select
-- their own profile, so every page failed ("Your account has been
-- deactivated" on login, because the profile lookup came back empty).
--
-- This grants exactly what the default setup leaves after the earlier
-- migrations, so local and cloud databases behave the same. On a database
-- that already has the default grants it changes nothing. Grants only let a
-- role use a table at all; Row Level Security still decides which rows.
--
-- anon gets nothing: no page reads tables before login.

-- Reference data: admins manage it, everyone reads it (RLS policies decide).
grant select, insert, update, delete
  on public.companies, public.projects, public.business_hours, public.holidays
  to authenticated;

-- Updates are column-level (name, muted_emails, font_size), granted earlier.
grant select, insert, delete on public.profiles to authenticated;

-- SLA settings: admins edit the single rows; nobody adds or removes them.
grant select, update on public.sla_settings, public.sla_policies to authenticated;

-- Inserts and updates are column-level, granted in earlier migrations.
grant select, delete
  on public.tickets, public.ticket_comments, public.ticket_work_logs, public.saved_views
  to authenticated;

-- Written only by triggers or security-definer functions.
grant select
  on public.ticket_activities, public.ticket_attachments, public.ticket_entry_views, public.ticket_work_log_reads
  to authenticated;

-- email_outbox stays closed to users (revoked in 20261021000008).

-- The secret key's role (createAdminClient, the send-emails function) uses
-- everything; it bypasses RLS anyway.
grant select, insert, update, delete on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;
