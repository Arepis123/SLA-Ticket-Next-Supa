/*
 * The ticket list's filters, shared by the list page, its saved views and
 * the save-view form in the browser (so no "server-only" here).
 */

/** Query-string keys a saved view captures, in a fixed order. */
export const VIEW_FILTER_KEYS = ["q", "status", "priority", "company", "system", "sla", "assignee", "from", "to", "sort"] as const;

export type ViewFilterKey = (typeof VIEW_FILTER_KEYS)[number];
export type ViewFilters = Partial<Record<ViewFilterKey, string>>;

/** Only the filters that are set, so two views compare equal regardless of empty keys. */
export function activeFilters(filters: ViewFilters): ViewFilters {
  return Object.fromEntries(VIEW_FILTER_KEYS.flatMap((key) => (filters[key] ? [[key, filters[key]]] : [])));
}

export function sameFilters(a: ViewFilters, b: ViewFilters): boolean {
  const left = activeFilters(a);
  const right = activeFilters(b);
  return VIEW_FILTER_KEYS.every((key) => (left[key] ?? "") === (right[key] ?? ""));
}

/** "/tickets?status=open&from=2026-11-01" for a set of filters. */
export function ticketsHref(filters: ViewFilters): string {
  const query = new URLSearchParams(activeFilters(filters) as Record<string, string>).toString();
  return query ? `/tickets?${query}` : "/tickets";
}

/** A real calendar date written as YYYY-MM-DD, or "" (Laravel's TicketFilters::date()). */
export function validDate(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : "";
}

/**
 * Midnight at the start of a day in the app's timezone, Asia/Kuala_Lumpur
 * (UTC+8 all year, no daylight saving), as an ISO timestamp for filtering
 * created_at. Matches formatDateTime() in src/lib/tickets.ts.
 */
export function startOfDay(date: string): string {
  return `${date}T00:00:00+08:00`;
}

/** Midnight at the start of the following day, for an inclusive "to" date. */
export function startOfNextDay(date: string): string {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return startOfDay(next.toISOString().slice(0, 10));
}
