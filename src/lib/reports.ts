import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { param } from "@/lib/params";
import { CATEGORY_LABELS, PRIORITIES, PRIORITY_LABELS, type TicketCategory, type TicketPriority } from "@/lib/tickets";

/*
 * Everything the Reports page, its CSV and its PDF show, worked out in one
 * place so the three can never disagree. Same figures as the Laravel
 * Admin\Reports component.
 */

type Supabase = Awaited<ReturnType<typeof createClient>>;

const TIMEZONE = "Asia/Kuala_Lumpur";

// ---------------------------------------------------------------------------
// Filters, read from the URL
// ---------------------------------------------------------------------------

export type ReportFilters = {
  /** "YYYY-MM-DD", inclusive, in Malaysian time. */
  start: string;
  end: string;
  company: string;
  system: string;
};

/** Today's date in Malaysia as "YYYY-MM-DD" (en-CA formats dates that way). */
export function todayInMalaysia(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: TIMEZONE });
}

/** Adds days to a "YYYY-MM-DD" date. Done in UTC so daylight saving can never shift it. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

/** The last 30 days by default, like the Laravel page. A reversed range is swapped round. */
export function filtersFrom(params: Record<string, string | string[] | undefined>): ReportFilters {
  const end = isDate(param(params.end)) ? param(params.end) : todayInMalaysia();
  const start = isDate(param(params.start)) ? param(params.start) : addDays(end, -29);
  const [from, to] = start <= end ? [start, end] : [end, start];

  return { start: from, end: to, company: param(params.company), system: param(params.system) };
}

/** The filters as a query string, for export links. */
export function filterQuery(filters: ReportFilters): string {
  const query = new URLSearchParams({ start: filters.start, end: filters.end });
  if (filters.company) query.set("company", filters.company);
  if (filters.system) query.set("system", filters.system);
  return query.toString();
}

/** Midnight at the start of `date` in Malaysia (UTC+8, no daylight saving). */
const malaysianMidnight = (date: string) => `${date}T00:00:00+08:00`;

// ---------------------------------------------------------------------------
// Loading the tickets
// ---------------------------------------------------------------------------

const COLUMNS = `
  reference, title, status, priority, category, created_at,
  response_due_at, resolution_due_at, first_responded_at, resolved_at, closed_at, paused_at, paused_minutes,
  sla_state,
  company:companies(id, name),
  project:projects(id, name),
  reporter:profiles!tickets_reporter_id_fkey(name),
  assignee:profiles!tickets_assignee_id_fkey(id, name)`;

/** Tickets opened in the period, oldest first. Runs as the admin, so RLS lets every ticket through. */
export async function loadReportTickets(supabase: Supabase, filters: ReportFilters) {
  // The API returns at most 1,000 rows per request (max_rows in
  // supabase/config.toml), so a long period is fetched a page at a time.
  const pageSize = 1000;
  const rows = [];

  for (let from = 0; ; from += pageSize) {
    let query = supabase
      .from("tickets")
      .select(COLUMNS)
      .gte("created_at", malaysianMidnight(filters.start))
      .lt("created_at", malaysianMidnight(addDays(filters.end, 1)))
      // Merged duplicates are left out, so one issue counts once (as in Laravel).
      .is("merged_into_id", null)
      .order("created_at")
      .order("id")
      .range(from, from + pageSize - 1);

    if (filters.company) query = query.eq("company_id", Number(filters.company));
    if (filters.system) query = query.eq("project_id", Number(filters.system));

    const { data, error } = await query;
    if (error) throw new Error(`Could not load the report: ${error.message}`);

    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

export type ReportTicket = Awaited<ReturnType<typeof loadReportTickets>>[number];

// ---------------------------------------------------------------------------
// Figures
// ---------------------------------------------------------------------------

const finished = (ticket: ReportTicket) => ticket.status === "resolved" || ticket.status === "closed";

/** When the SLA clock stopped (paused or resolved), otherwise now; as in the database. */
const clockOf = (ticket: ReportTicket) => new Date(ticket.paused_at ?? ticket.resolved_at ?? Date.now());

/** Responded late, or still waiting for a response after its deadline. */
const responseBreached = (ticket: ReportTicket) =>
  new Date(ticket.first_responded_at ?? clockOf(ticket)) > new Date(ticket.response_due_at);

const minutesBetween = (from: string, to: string) => (new Date(to).getTime() - new Date(from).getTime()) / 60000;

/** Minutes from opening to resolution, without the time the clock was paused. */
export function resolutionMinutes(ticket: ReportTicket): number | null {
  return ticket.resolved_at ? Math.max(0, minutesBetween(ticket.created_at, ticket.resolved_at) - ticket.paused_minutes) : null;
}

/** 45 -> "45m", 135 -> "2h 15m", 1530 -> "1d 1h" (Laravel's Duration::human). */
export function humanDuration(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.floor(m / 60)}h ${m % 60}m`;
  return `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h`;
}

const average = (values: number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);
const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : null);

export type Figures = {
  opened: number;
  resolved: number;
  open: number;
  breached: number;
  /** Of resolved tickets, the share resolved in time; null when none were resolved. */
  compliance: number | null;
  avgResolution: string | null;
};

export function summarise(tickets: ReportTicket[]): Figures {
  const done = tickets.filter(finished);
  const resolutionTimes = done.map(resolutionMinutes).filter((minutes): minutes is number => minutes !== null);
  const avg = average(resolutionTimes);

  return {
    opened: tickets.length,
    resolved: done.length,
    open: tickets.length - done.length,
    breached: tickets.filter((ticket) => ticket.sla_state === "breached").length,
    compliance: percent(done.filter((ticket) => ticket.sla_state === "met").length, done.length),
    avgResolution: avg === null ? null : humanDuration(avg),
  };
}

export type Summary = Figures & {
  /** Of tickets whose first response is decided (given, or overdue), the share on time. */
  responseCompliance: number | null;
  avgResponse: string | null;
};

export function summary(tickets: ReportTicket[]): Summary {
  const responded = tickets.filter((ticket) => ticket.first_responded_at);
  const decided = tickets.filter((ticket) => ticket.first_responded_at || responseBreached(ticket));
  const avg = average(responded.map((ticket) => minutesBetween(ticket.created_at, ticket.first_responded_at!)));

  return {
    ...summarise(tickets),
    responseCompliance: percent(decided.filter((ticket) => !responseBreached(ticket)).length, decided.length),
    avgResponse: avg === null ? null : humanDuration(avg),
  };
}

export type BreakdownRow = Figures & { key: string; label: string };
export type Breakdown = { key: string; label: string; rows: BreakdownRow[] };

/** Groups the tickets and summarises each group, busiest first. */
function rows(tickets: ReportTicket[], key: (ticket: ReportTicket) => string, label: (ticket: ReportTicket) => string): BreakdownRow[] {
  const groups = new Map<string, ReportTicket[]>();
  for (const ticket of tickets) {
    groups.set(key(ticket), [...(groups.get(key(ticket)) ?? []), ticket]);
  }

  return [...groups.entries()]
    .map(([groupKey, group]) => ({ key: groupKey, label: label(group[0]), ...summarise(group) }))
    .sort((a, b) => b.opened - a.opened || a.label.localeCompare(b.label));
}

const PRIORITY_ORDER = PRIORITIES.map((priority) => priority.value);

export function breakdowns(tickets: ReportTicket[]): Breakdown[] {
  return [
    { key: "company", label: "Client", rows: rows(tickets, (t) => String(t.company?.id), (t) => t.company?.name ?? "—") },
    {
      key: "system",
      label: "System",
      rows: rows(tickets, (t) => String(t.project?.id), (t) => `${t.project?.name} · ${t.company?.name}`),
    },
    {
      key: "priority",
      label: "Priority",
      // Critical first rather than busiest first: that is how people read priorities.
      rows: rows(tickets, (t) => t.priority, (t) => PRIORITY_LABELS[t.priority as TicketPriority]).sort(
        (a, b) => PRIORITY_ORDER.indexOf(a.key as TicketPriority) - PRIORITY_ORDER.indexOf(b.key as TicketPriority),
      ),
    },
    { key: "assignee", label: "Assignee", rows: rows(tickets, (t) => t.assignee?.id ?? "none", (t) => t.assignee?.name ?? "Unassigned") },
    { key: "category", label: "Category", rows: rows(tickets, (t) => t.category, (t) => CATEGORY_LABELS[t.category as TicketCategory]) },
  ];
}

// ---------------------------------------------------------------------------
// Trend: tickets opened per day, week or month
// ---------------------------------------------------------------------------

export type TrendPoint = { label: string; value: number; breached: number };

/**
 * One bar per day for up to a month, per week up to six months, per month
 * beyond that, like the Laravel chart.
 */
export function trend(tickets: ReportTicket[], filters: ReportFilters): TrendPoint[] {
  const days = Math.round((Date.parse(filters.end) - Date.parse(filters.start)) / 86400000) + 1;
  const unit = days <= 31 ? "day" : days <= 183 ? "week" : "month";

  // The local date a ticket was opened on, then the start of its day/week/month.
  const localDate = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TIMEZONE });
  const bucketOf = (date: string) => {
    if (unit === "day") return date;
    if (unit === "month") return `${date.slice(0, 7)}-01`;
    const weekday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
    return addDays(date, -weekday);
  };
  const next = (bucket: string) => {
    if (unit === "day") return addDays(bucket, 1);
    if (unit === "week") return addDays(bucket, 7);
    const d = new Date(`${bucket}T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + 1);
    return d.toISOString().slice(0, 10);
  };
  const label = (bucket: string) =>
    new Date(`${bucket}T00:00:00Z`).toLocaleDateString("en-MY", {
      timeZone: "UTC",
      ...(unit === "month" ? { month: "short", year: "numeric" } : { day: "numeric", month: "short" }),
    });

  const counts = new Map<string, { value: number; breached: number }>();
  for (const ticket of tickets) {
    const bucket = bucketOf(localDate(ticket.created_at));
    const count = counts.get(bucket) ?? { value: 0, breached: 0 };
    count.value++;
    if (ticket.sla_state === "breached") count.breached++;
    counts.set(bucket, count);
  }

  const points: TrendPoint[] = [];
  for (let bucket = bucketOf(filters.start); bucket <= filters.end; bucket = next(bucket)) {
    points.push({ label: label(bucket), ...(counts.get(bucket) ?? { value: 0, breached: 0 }) });
  }
  return points;
}

// ---------------------------------------------------------------------------
// Export helpers
// ---------------------------------------------------------------------------

/** "sla-ticket-report-2026-09-23-to-2026-10-22.csv" */
export function exportFilename(filters: ReportFilters, extension: string): string {
  return `sla-ticket-report-${filters.start}-to-${filters.end}.${extension}`;
}

/** "23 Sep 2026" from "2026-09-23". */
export function formatDay(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-MY", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
}

/** "2026-10-21 14:05" in Malaysian time, for the CSV: sortable and readable. */
export function csvDateTime(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("sv-SE", { timeZone: TIMEZONE }).slice(0, 16);
}

/**
 * Stops spreadsheet apps from running client-typed text as a formula: a cell
 * starting with = + - @ (or a tab / carriage return) gets a leading quote.
 */
export function csvSafe(value: string | number | null | undefined): string {
  const text = String(value ?? "");
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

/** One CSV line: every cell quoted, quotes doubled. */
export function csvLine(cells: (string | number | null | undefined)[]): string {
  return cells.map((cell) => `"${csvSafe(cell).replaceAll('"', '""')}"`).join(",") + "\r\n";
}
