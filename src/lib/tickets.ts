import type { Color } from "@/lib/colors";
import type { Database } from "@/lib/database.types";

/*
 * Labels and colours for the ticket enums, like label() and color() on the
 * Laravel enums. No "server-only" here: forms in the browser use them too.
 */

type Enums = Database["public"]["Enums"];
export type TicketStatus = Enums["ticket_status"];
export type TicketPriority = Enums["ticket_priority"];
export type TicketCategory = Enums["ticket_category"];
export type TicketEnvironment = Enums["ticket_environment"];
export type ResolutionType = Enums["ticket_resolution_type"];

export const STATUS_LABELS: Record<TicketStatus, string> = {
  open: "Open",
  acknowledged: "Acknowledged",
  in_progress: "In Progress",
  pending_client: "Pending Client",
  resolved: "Resolved",
  closed: "Closed",
  reopened: "Reopened",
};

/** Same colours as TicketStatus::color() in the Laravel app. */
export const STATUS_COLORS: Record<TicketStatus, Color> = {
  open: "sky",
  acknowledged: "indigo",
  in_progress: "amber",
  pending_client: "orange",
  resolved: "green",
  closed: "zinc",
  reopened: "rose",
};

/** Statuses staff may move a ticket to. "Reopened" only comes from the client. */
export const STAFF_STATUSES = ["open", "acknowledged", "in_progress", "pending_client", "resolved", "closed"] as const satisfies readonly TicketStatus[];

/** Not finished yet: being worked on, or waiting for the client. */
export const UNRESOLVED_STATUSES: TicketStatus[] = ["open", "acknowledged", "in_progress", "reopened", "pending_client"];

export const PRIORITIES: { value: TicketPriority; label: string; description: string }[] = [
  { value: "critical", label: "Critical", description: "System down or unusable, no workaround" },
  { value: "high", label: "High", description: "Major feature broken, business impacted" },
  { value: "medium", label: "Medium", description: "Feature partially broken, workaround exists" },
  { value: "low", label: "Low", description: "Minor issue, cosmetic or question" },
];

export const PRIORITY_LABELS = Object.fromEntries(PRIORITIES.map((p) => [p.value, p.label])) as Record<TicketPriority, string>;

export const PRIORITY_COLORS: Record<TicketPriority, Color> = {
  critical: "red",
  high: "orange",
  medium: "yellow",
  low: "zinc",
};

export const CATEGORY_LABELS: Record<TicketCategory, string> = {
  bug: "Bug",
  error: "Error / Crash",
  performance: "Performance",
  data_issue: "Data Issue",
  access: "Login / Access",
  other: "Other",
};

export const ENVIRONMENT_LABELS: Record<TicketEnvironment, string> = {
  production: "Production",
  staging: "Staging / UAT",
  development: "Development",
};

/** How a resolved or closed ticket was dealt with (Laravel's ResolutionType). */
export const RESOLUTION_TYPES: { value: ResolutionType; label: string; description: string }[] = [
  { value: "code_change", label: "Code change", description: "The fix changed application code and needs a deployment." },
  { value: "data_fix", label: "Data fix", description: "Only data in the database was corrected; no code was changed." },
  {
    value: "not_related",
    label: "Not related",
    description: "Closed without a fix: out of scope, not a system issue, or no work was needed.",
  },
];

export const RESOLUTION_LABELS = Object.fromEntries(RESOLUTION_TYPES.map((t) => [t.value, t.label])) as Record<ResolutionType, string>;

/** Fix types offered when moving a ticket to `status`. "Not related" only fits closing: resolving means something was fixed. */
export function resolutionTypesFor(status: TicketStatus) {
  return status === "closed" ? RESOLUTION_TYPES : RESOLUTION_TYPES.filter((type) => type.value !== "not_related");
}

/**
 * Whether staff must say how the ticket was dealt with before moving it to
 * `status`. Closing a ticket that was already resolved keeps its fix type.
 * The database enforces the same rule (before_ticket_update()).
 */
export function needsResolutionType(status: TicketStatus, current: { status: TicketStatus; resolution_type: ResolutionType | null }) {
  if (status === current.status) return false;
  return status === "resolved" || (status === "closed" && current.resolution_type === null);
}

/** What a timeline entry says after the person's name, e.g. "changed status from Open to Resolved". */
export function describeActivity(type: string, properties: unknown): string {
  const props = (properties ?? {}) as Record<string, string | null>;
  const status = (value: string | null) => STATUS_LABELS[value as TicketStatus] ?? value ?? "—";
  const priority = (value: string | null) => PRIORITY_LABELS[value as TicketPriority] ?? value ?? "—";
  const category = (value: string | null) => CATEGORY_LABELS[value as TicketCategory] ?? value ?? "—";

  switch (type) {
    case "created":
      return "opened this ticket";
    case "status_changed":
      return props.resolution_type
        ? `changed status from ${status(props.from)} to ${status(props.to)} (${RESOLUTION_LABELS[props.resolution_type as ResolutionType] ?? "—"})`
        : `changed status from ${status(props.from)} to ${status(props.to)}`;
    case "priority_changed":
      return `changed priority from ${priority(props.from)} to ${priority(props.to)}`;
    case "project_changed":
      return `moved this ticket from system ${props.from_name ?? "—"} to ${props.to_name ?? "—"}`;
    case "category_changed":
      return `changed type from ${category(props.from)} to ${category(props.to)}`;
    case "merged_into":
      return `merged this ticket into ${props.reference ?? "—"}`;
    case "merged_from":
      return `merged ${props.reference ?? "—"} into this ticket`;
    case "unmerged":
      return `unmerged this ticket from ${props.reference ?? "—"}`;
    case "duplicate_removed":
      return `unmerged ${props.reference ?? "—"} from this ticket`;
    case "assigned":
      return props.to ? `assigned this ticket to ${props.to}` : "unassigned this ticket";
    case "auto_closed":
      return "closed this ticket automatically after no client response";
    case "response_breached":
      return "recorded that the first response SLA was breached";
    case "resolution_breached":
      return "recorded that the resolution SLA was breached";
    case "at_risk":
      return "warned that the resolution SLA is at risk";
    default:
      return type.replaceAll("_", " ");
  }
}

/** "21 Oct 2026, 2:05 pm" in Kuala Lumpur time, whatever the server's timezone. */
export function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kuala_Lumpur",
  }).format(new Date(value));
}

/** "3 hours ago", "in 2 days": like Carbon's diffForHumans(). */
export function timeAgo(value: string, now: Date = new Date()): string {
  const seconds = (new Date(value).getTime() - now.getTime()) / 1000;
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 31536000],
    ["month", 2592000],
    ["week", 604800],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  const format = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) {
      return format.format(Math.round(seconds / size), unit);
    }
  }
  return "just now";
}
