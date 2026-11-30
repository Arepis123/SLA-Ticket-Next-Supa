/*
 * SLA wording and formatting, like the Laravel SlaState enum and
 * SlaPolicy::formatMinutes(). The state itself is worked out by the database
 * (the sla_state computed field), so pages only ever display it.
 */

import type { Color } from "@/lib/colors";

export type SlaState = "on_track" | "at_risk" | "breached" | "paused" | "met";

export const SLA_LABELS: Record<SlaState, string> = {
  on_track: "On track",
  at_risk: "At risk",
  breached: "Breached",
  paused: "Paused",
  met: "Met",
};

export const SLA_COLORS: Record<SlaState, Color> = {
  on_track: "green",
  at_risk: "amber",
  breached: "red",
  paused: "zinc",
  met: "emerald",
};

export function isSlaState(value: string | null | undefined): value is SlaState {
  return Boolean(value && value in SLA_LABELS);
}

/** 90 -> "1h 30m", 1440 -> "1d", 4320 -> "3d". */
export function formatMinutes(minutes: number): string {
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = Math.round(minutes % 60);
  return [days && `${days}d`, hours && `${hours}h`, mins && `${mins}m`].filter(Boolean).join(" ") || "0m";
}

/** "3h 20m left" or "Overdue by 1d 2h", measured against `now` (or when the clock stopped). */
export function countdown(dueAt: string, now: Date = new Date()): string {
  const minutes = Math.round((new Date(dueAt).getTime() - now.getTime()) / 60000);
  // Two parts at most, like Carbon's diffForHumans(parts: 2).
  const short = (value: number) => formatMinutes(value).split(" ").slice(0, 2).join(" ");
  return minutes >= 0 ? `${short(minutes)} left` : `Overdue by ${short(-minutes)}`;
}

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/**
 * The moment a ticket's SLA is measured at: when its clock stopped (paused or
 * resolved), otherwise now. Matches the database's private.sla_clock().
 */
export function slaClock(ticket: { paused_at: string | null; resolved_at: string | null }): Date {
  return new Date(ticket.paused_at ?? ticket.resolved_at ?? Date.now());
}

/** "YYYY-MM-DD" of the day `days` ago, for date filters. */
export function isoDateDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
}

/**
 * The one-line SLA hint for the ticket list. A missed first response comes
 * first: a ticket can be breached on response while it still has time left
 * to be resolved, and "Breached · 2h left" would read as a contradiction.
 */
export function slaHint(ticket: {
  status: string;
  response_due_at: string;
  resolution_due_at: string;
  first_responded_at: string | null;
  paused_at: string | null;
  resolved_at: string | null;
}): string | null {
  if (ticket.status === "resolved" || ticket.status === "closed") {
    return null;
  }

  const clock = slaClock(ticket);

  if (!ticket.first_responded_at && clock > new Date(ticket.response_due_at)) {
    return `Response ${countdown(ticket.response_due_at, clock).toLowerCase()}`;
  }

  return countdown(ticket.resolution_due_at, clock);
}
