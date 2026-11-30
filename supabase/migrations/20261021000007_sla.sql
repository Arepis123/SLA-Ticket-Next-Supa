-- Step 6: the SLA clock.
--
-- Every ticket gets a first-response and a resolution deadline from its
-- priority. The clock pauses while the ticket waits on the client (pending,
-- resolved, closed) and, for priorities that use business hours, only runs
-- while the office is open. Same rules as the Laravel app's BusinessCalendar
-- and Ticket::recalculateDueDates(), written in SQL so they apply however a
-- ticket changes, and so step 7's scheduled checks can run inside Supabase.

-- ---------------------------------------------------------------------------
-- Settings tables
-- ---------------------------------------------------------------------------

-- A table with exactly one row: the primary key can only ever be true.
create table public.sla_settings (
  id boolean primary key default true check (id),
  -- The timezone office hours and holidays are written in.
  timezone text not null default 'Asia/Kuala_Lumpur',
  -- Percentage of the resolution window after which a ticket is "at risk".
  at_risk_threshold int not null default 75 check (at_risk_threshold between 1 and 99),
  updated_at timestamptz not null default now()
);

insert into public.sla_settings default values;

-- Rejects a misspelt timezone: converting a time to an unknown zone raises an error.
create function public.check_sla_timezone()
returns trigger
language plpgsql
as $$
begin
  perform now() at time zone new.timezone;
  return new;
end;
$$;

create trigger sla_settings_check_timezone before insert or update on public.sla_settings
  for each row execute function public.check_sla_timezone();

create table public.sla_policies (
  priority public.ticket_priority primary key,
  response_minutes int not null check (response_minutes > 0),
  resolution_minutes int not null check (resolution_minutes >= response_minutes),
  -- Only count office hours (see business_hours). Off: the clock runs 24/7.
  business_hours boolean not null default false,
  updated_at timestamptz not null default now()
);

-- The Laravel defaults: 1h / 8h, 4h / 1d, 8h / 3d, 1d / 7d.
insert into public.sla_policies (priority, response_minutes, resolution_minutes) values
  ('critical', 60, 8 * 60),
  ('high', 4 * 60, 24 * 60),
  ('medium', 8 * 60, 3 * 24 * 60),
  ('low', 24 * 60, 7 * 24 * 60);

-- Opening hours per weekday, ISO numbering: 1 = Monday ... 7 = Sunday.
-- A missing day is closed. No rows at all means open 24/7.
create table public.business_hours (
  weekday smallint primary key check (weekday between 1 and 7),
  opens_at time not null,
  closes_at time not null,
  check (closes_at > opens_at)
);

-- A sensible office week to start from. It has no effect until a priority opts in.
insert into public.business_hours (weekday, opens_at, closes_at)
select weekday, '09:00', '18:00' from generate_series(1, 5) as weekday;

create table public.holidays (
  date date primary key,
  name text not null check (length(trim(name)) between 1 and 100)
);

create trigger sla_settings_updated_at before update on public.sla_settings
  for each row execute function public.set_updated_at();
create trigger sla_policies_updated_at before update on public.sla_policies
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Business-time arithmetic (Laravel's BusinessCalendar)
-- ---------------------------------------------------------------------------

create function private.sla_timezone()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select timezone from public.sla_settings;
$$;

create function private.has_business_hours()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.business_hours);
$$;

-- Opening and closing moment on a local calendar day; nulls when closed.
-- "day + time" is a local date-time, "at time zone" turns it into a real moment.
create function private.business_window(day date, out opens timestamptz, out closes timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (day + h.opens_at) at time zone private.sla_timezone(),
    (day + h.closes_at) at time zone private.sla_timezone()
  from public.business_hours h
  where h.weekday = extract(isodow from day)
    and not exists (select 1 from public.holidays where date = day);
$$;

-- The moment `minutes` of office time after `start_at` have passed.
create function private.add_business_minutes(start_at timestamptz, minutes int)
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  remaining interval := make_interval(mins => greatest(minutes, 0));
  day date := (start_at at time zone private.sla_timezone())::date;
  window_ record;
  from_at timestamptz;
begin
  if minutes <= 0 or not private.has_business_hours() then
    return start_at + remaining;
  end if;

  -- Walk forward one day at a time, using up each day's open hours.
  for i in 1..3660 loop
    select * into window_ from private.business_window(day);

    if window_.opens is not null then
      from_at := greatest(start_at, window_.opens);

      if from_at < window_.closes then
        if remaining <= window_.closes - from_at then
          return from_at + remaining;
        end if;
        remaining := remaining - (window_.closes - from_at);
      end if;
    end if;

    day := day + 1;
  end loop;

  return start_at + remaining;
end;
$$;

-- Seconds of office time between two moments; 0 if `to_at` is not later.
create function private.business_seconds(from_at timestamptz, to_at timestamptz)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  day date;
  last_day date;
  window_ record;
  total bigint := 0;
begin
  if to_at <= from_at then
    return 0;
  end if;
  if not private.has_business_hours() then
    return extract(epoch from to_at - from_at)::bigint;
  end if;

  day := (from_at at time zone private.sla_timezone())::date;
  last_day := (to_at at time zone private.sla_timezone())::date;

  while day <= last_day and day - (from_at::date) < 3660 loop
    select * into window_ from private.business_window(day);

    if window_.opens is not null and greatest(from_at, window_.opens) < least(to_at, window_.closes) then
      total := total + extract(epoch from least(to_at, window_.closes) - greatest(from_at, window_.opens))::bigint;
    end if;

    day := day + 1;
  end loop;

  return total;
end;
$$;

-- Office hours only count when the priority opts in AND hours are set up.
create function private.uses_business_hours(p_priority public.ticket_priority)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select business_hours from public.sla_policies where priority = p_priority), false)
    and private.has_business_hours();
$$;

-- A ticket's deadlines: its targets counted from when it was opened, pushed
-- back by however long it has been paused so far.
create function private.sla_due_dates(
  p_priority public.ticket_priority,
  p_created_at timestamptz,
  p_paused_minutes int,
  p_paused_business_minutes int,
  out response_due_at timestamptz,
  out resolution_due_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  policy public.sla_policies;
begin
  select * into policy from public.sla_policies where priority = p_priority;

  if private.uses_business_hours(p_priority) then
    response_due_at := private.add_business_minutes(p_created_at, p_paused_business_minutes + policy.response_minutes);
    resolution_due_at := private.add_business_minutes(p_created_at, p_paused_business_minutes + policy.resolution_minutes);
  else
    response_due_at := p_created_at + make_interval(mins => p_paused_minutes + policy.response_minutes);
    resolution_due_at := p_created_at + make_interval(mins => p_paused_minutes + policy.resolution_minutes);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- SLA columns on tickets
-- ---------------------------------------------------------------------------

alter table public.tickets
  add column response_due_at timestamptz,
  add column resolution_due_at timestamptz,
  add column first_responded_at timestamptz,
  -- Set while the clock is stopped (pending client, resolved, closed).
  add column paused_at timestamptz,
  -- Pause time so far, both ways, so a priority change can switch between a
  -- 24/7 clock and a business-hours one without losing it.
  add column paused_minutes int not null default 0,
  add column paused_business_minutes int not null default 0,
  -- When a breach or warning was recorded (set by step 7's scheduled check).
  add column response_breached_at timestamptz,
  add column resolution_breached_at timestamptz,
  add column at_risk_notified_at timestamptz;

create index tickets_resolution_due_at_idx on public.tickets (resolution_due_at);

-- Bulk SLA recalculations should not make every ticket look "just updated".
-- A transaction can set app.keep_updated_at to skip the timestamp.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  if coalesce(current_setting('app.keep_updated_at', true), '') <> 'on' then
    new.updated_at = now();
  end if;
  return new;
end;
$$;

create function public.ticket_sla()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_running boolean := new.status in ('open', 'acknowledged', 'in_progress', 'reopened');
  was_running boolean;
  recalculate boolean := tg_op = 'INSERT';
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
    into new.response_due_at, new.resolution_due_at
    from private.sla_due_dates(new.priority, new.created_at, new.paused_minutes, new.paused_business_minutes) d;
  end if;

  -- Finishing late counts as a breach even if the scheduled check missed it.
  if new.status in ('resolved', 'closed') and new.resolution_breached_at is null
     and coalesce(new.resolved_at, now()) > new.resolution_due_at then
    new.resolution_breached_at := now();
  end if;

  return new;
end;
$$;

-- Trigger names decide the order (alphabetical): tickets_before_update and
-- tickets_prepare_new run first, so resolved_at and created_at are set.
create trigger tickets_sla before insert or update on public.tickets
  for each row execute function public.ticket_sla();

-- A public reply from staff is a first response too (an internal note is not).
create function public.comment_first_response()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not new.is_internal and (select role from public.profiles where id = new.user_id) in ('admin', 'internal') then
    update public.tickets
    set first_responded_at = new.created_at
    where id = new.ticket_id and first_responded_at is null;
  end if;

  return null;
end;
$$;

create trigger ticket_comments_first_response after insert on public.ticket_comments
  for each row execute function public.comment_first_response();

revoke execute on function public.ticket_sla, public.comment_first_response, public.check_sla_timezone
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Existing tickets
-- ---------------------------------------------------------------------------

set local app.keep_updated_at = 'on';

update public.tickets t
set
  paused_at = case when t.status in ('pending_client', 'resolved', 'closed') then t.updated_at end,
  first_responded_at = (
    select min(at) from (
      select c.created_at as at from public.ticket_comments c
      join public.profiles p on p.id = c.user_id
      where c.ticket_id = t.id and not c.is_internal and p.role in ('admin', 'internal')
      union all
      select a.created_at from public.ticket_activities a
      join public.profiles p on p.id = a.user_id
      where a.ticket_id = t.id and a.type = 'status_changed' and p.role in ('admin', 'internal')
    ) responses
  );

update public.tickets t
set (response_due_at, resolution_due_at) = (
  select d.response_due_at, d.resolution_due_at
  from private.sla_due_dates(t.priority, t.created_at, t.paused_minutes, t.paused_business_minutes) d
);

update public.tickets
set resolution_breached_at = coalesce(resolved_at, closed_at)
where status in ('resolved', 'closed') and coalesce(resolved_at, closed_at) > resolution_due_at;

-- Every ticket has deadlines from now on.
alter table public.tickets
  alter column response_due_at set not null,
  alter column resolution_due_at set not null;

-- ---------------------------------------------------------------------------
-- Changing the rules re-times open tickets
-- ---------------------------------------------------------------------------
-- New targets, hours or holidays move the deadlines of tickets still in
-- progress. Ones that already breached keep theirs: the breach is recorded.

create function private.recalculate_open_due_dates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('app.keep_updated_at', 'on', true);

  update public.tickets t
  set (response_due_at, resolution_due_at) = (
    select d.response_due_at, d.resolution_due_at
    from private.sla_due_dates(t.priority, t.created_at, t.paused_minutes, t.paused_business_minutes) d
  )
  where t.status not in ('resolved', 'closed') and t.resolution_breached_at is null;

  perform set_config('app.keep_updated_at', 'off', true);
  return null;
end;
$$;

create trigger sla_policies_retime after update on public.sla_policies
  for each statement execute function private.recalculate_open_due_dates();
create trigger business_hours_retime after insert or update or delete on public.business_hours
  for each statement execute function private.recalculate_open_due_dates();
create trigger holidays_retime after insert or update or delete on public.holidays
  for each statement execute function private.recalculate_open_due_dates();
create trigger sla_settings_retime after update of timezone on public.sla_settings
  for each statement execute function private.recalculate_open_due_dates();

-- ---------------------------------------------------------------------------
-- Live SLA state, readable like a column
-- ---------------------------------------------------------------------------
-- A function in the public schema that takes a tickets row is a "computed
-- field": select("*, sla_state") returns it as if it were a column, and the
-- list can filter on it. It is worked out at read time, so it is never stale.

-- Paused tickets are measured at the moment they paused.
create function private.sla_clock(t public.tickets)
returns timestamptz
language sql
stable
as $$
  select coalesce(t.paused_at, t.resolved_at, now());
$$;

create function public.resolution_progress(t public.tickets)
returns numeric
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  window_seconds numeric;
  elapsed_seconds numeric;
  started timestamptz;
begin
  if private.uses_business_hours(t.priority) then
    window_seconds := private.business_seconds(t.created_at, t.resolution_due_at) - t.paused_business_minutes * 60;
    elapsed_seconds := private.business_seconds(t.created_at, private.sla_clock(t)) - t.paused_business_minutes * 60;
  else
    started := t.created_at + make_interval(mins => t.paused_minutes);
    window_seconds := extract(epoch from t.resolution_due_at - started);
    elapsed_seconds := extract(epoch from private.sla_clock(t) - started);
  end if;

  if window_seconds <= 0 then
    return 100;
  end if;

  return round(greatest(0, elapsed_seconds) / window_seconds * 100, 1);
end;
$$;

-- on_track, at_risk, breached, paused or met (same order of checks as Laravel).
create function public.sla_state(t public.tickets)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  clock timestamptz := private.sla_clock(t);
begin
  if t.status in ('resolved', 'closed') then
    return case when clock > t.resolution_due_at then 'breached' else 'met' end;
  end if;

  if clock > t.resolution_due_at or coalesce(t.first_responded_at, clock) > t.response_due_at then
    return 'breached';
  end if;

  if t.paused_at is not null then
    return 'paused';
  end if;

  return case
    when public.resolution_progress(t) >= (select at_risk_threshold from public.sla_settings) then 'at_risk'
    else 'on_track'
  end;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security for the settings
-- ---------------------------------------------------------------------------
-- Everyone may read them (clients see the targets when reporting a bug and
-- the office hours); only admins change them.

alter table public.sla_settings enable row level security;
alter table public.sla_policies enable row level security;
alter table public.business_hours enable row level security;
alter table public.holidays enable row level security;

create policy "Everyone reads SLA settings" on public.sla_settings for select to authenticated using (true);
create policy "Everyone reads SLA targets" on public.sla_policies for select to authenticated using (true);
create policy "Everyone reads office hours" on public.business_hours for select to authenticated using (true);
create policy "Everyone reads holidays" on public.holidays for select to authenticated using (true);

create policy "Admins change SLA settings" on public.sla_settings for update to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy "Admins change SLA targets" on public.sla_policies for update to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy "Admins manage office hours" on public.business_hours for all to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy "Admins manage holidays" on public.holidays for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

-- The single settings row and the four priorities are never added or removed.
revoke insert, delete on public.sla_settings, public.sla_policies from authenticated;
