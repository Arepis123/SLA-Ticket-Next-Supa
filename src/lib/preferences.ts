import type { UserRole } from "@/lib/auth";

/*
 * Per-user settings: which emails to receive and the text size. Shared by the
 * settings pages and the layout, and safe in the browser (no "server-only").
 */

type Who = { role: UserRole };

/**
 * The emails a user can switch off one by one, like Laravel's
 * EmailNotification enum. `value` is the email_outbox template name, which is
 * what profiles.muted_emails stores and queue_email() checks.
 */
export const EMAIL_TYPES: { value: string; label: string; description: string; reaches: (user: Who) => boolean }[] = [
  { value: "ticket_created", label: "New tickets", description: "When a client reports a new ticket.", reaches: (u) => u.role === "admin" },
  { value: "ticket_assigned", label: "Ticket assigned to you", description: "When a ticket is assigned to you.", reaches: (u) => u.role !== "client" },
  { value: "status_changed", label: "Status changes", description: "When a ticket you follow changes status.", reaches: () => true },
  { value: "new_comment", label: "New comments", description: "When someone replies on a ticket you follow.", reaches: () => true },
  { value: "new_work_log", label: "Work updates", description: "When the team logs work on your ticket.", reaches: (u) => u.role === "client" },
  { value: "ticket_merged", label: "Merged tickets", description: "When your ticket is merged into another one.", reaches: (u) => u.role === "client" },
  { value: "sla_alert", label: "SLA alerts", description: "When a ticket nears or breaches its SLA.", reaches: (u) => u.role !== "client" },
  {
    value: "client_reminder",
    label: "Waiting on you reminders",
    description: "A twice-daily digest of tickets that need your reply or confirmation.",
    reaches: (u) => u.role === "client",
  },
];

/** Text sizes; each scales the root font size, so spacing in rem grows with the text. */
export const FONT_SIZES = [
  { value: "small", label: "Small", scale: "87.5%" },
  { value: "default", label: "Default", scale: "100%" },
  { value: "large", label: "Large", scale: "112.5%" },
  { value: "extra-large", label: "Extra large", scale: "125%" },
] as const;

export type FontSize = (typeof FONT_SIZES)[number]["value"];

export function fontScale(value: string): string {
  return FONT_SIZES.find((size) => size.value === value)?.scale ?? "100%";
}
