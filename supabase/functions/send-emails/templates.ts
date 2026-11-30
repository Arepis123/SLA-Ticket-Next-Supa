// The wording of each email. The database only stores a template name and
// its data (email_outbox.template / .data); this file turns them into text.

export type OutboxEmail = {
  id: number;
  to_email: string;
  to_name: string | null;
  template: string;
  data: Record<string, unknown>;
};

type Rendered = { subject: string; html: string; text: string };

const STATUS: Record<string, string> = { pending_client: "Waiting for your reply", resolved: "Resolved, please confirm" };
const PRIORITY: Record<string, string> = { critical: "Critical", high: "High", medium: "Medium", low: "Low" };

// Anything from the database goes through this before entering HTML: ticket
// titles are typed by clients and must not be able to inject markup.
const escape = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const when = (iso: unknown) =>
  new Intl.DateTimeFormat("en-MY", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kuala_Lumpur" }).format(new Date(String(iso)));

function layout(heading: string, body: string, button?: { label: string; url: string }): string {
  return `<!doctype html>
<html><body style="margin:0;background:#f4f4f5;font-family:-apple-system,Segoe UI,Arial,sans-serif;color:#18181b">
  <div style="max-width:560px;margin:0 auto;padding:24px">
    <div style="background:#fff;border-radius:8px;padding:24px;border:1px solid #e4e4e7">
      <h1 style="font-size:18px;margin:0 0 16px">${escape(heading)}</h1>
      ${body}
      ${button ? `<p style="margin:24px 0 0"><a href="${escape(button.url)}" style="background:#18181b;color:#fff;text-decoration:none;padding:10px 16px;border-radius:6px;font-size:14px;display:inline-block">${escape(button.label)}</a></p>` : ""}
    </div>
    <p style="font-size:12px;color:#71717a;margin:16px 0 0">SLA Ticket</p>
  </div>
</body></html>`;
}

const ALERTS: Record<string, { subject: string; line: string }> = {
  response_breached: { subject: "First response SLA breached", line: "Nobody has responded to this ticket in time." },
  resolution_breached: { subject: "Resolution SLA breached", line: "This ticket has passed its resolution deadline." },
  at_risk: { subject: "Resolution SLA at risk", line: "Most of the time to resolve this ticket has been used." },
};

function slaAlert(data: Record<string, unknown>, appUrl: string): Rendered {
  const alert = ALERTS[String(data.type)] ?? { subject: "SLA alert", line: "" };
  const url = `${appUrl}/tickets/${data.reference}`;
  const due = data.type === "response_breached" ? data.response_due_at : data.resolution_due_at;

  return {
    subject: `[${data.reference}] ${alert.subject}`,
    html: layout(
      alert.subject,
      `<p style="margin:0 0 12px">${escape(alert.line)}</p>
       <p style="margin:0 0 4px"><strong>${escape(data.reference)}</strong> — ${escape(data.title)}</p>
       <p style="margin:0;color:#52525b;font-size:14px">Priority: ${escape(PRIORITY[String(data.priority)])} · Due ${escape(when(due))}</p>`,
      { label: "Open ticket", url },
    ),
    text: `${alert.subject}\n\n${alert.line}\n${data.reference} — ${data.title}\nPriority: ${PRIORITY[String(data.priority)]} · Due ${when(due)}\n\n${url}`,
  };
}

type ReminderTicket = { reference: string; title: string; status: string; system: string };

function clientReminder(data: Record<string, unknown>, name: string | null, appUrl: string): Rendered {
  const tickets = (data.tickets ?? []) as ReminderTicket[];
  const autoClose = Number(data.auto_close_days ?? 0);
  const groups = ["pending_client", "resolved"].map((status) => ({ status, items: tickets.filter((t) => t.status === status) }));

  const htmlGroups = groups
    .filter((group) => group.items.length)
    .map(
      (group) => `<h2 style="font-size:15px;margin:20px 0 8px">${escape(STATUS[group.status])}</h2>
        <ul style="padding-left:18px;margin:0">${group.items
          .map((t) => `<li style="margin:0 0 6px"><a href="${escape(`${appUrl}/tickets/${t.reference}`)}">${escape(t.reference)}</a> — ${escape(t.title)} <span style="color:#71717a">(${escape(t.system)})</span></li>`)
          .join("")}</ul>`,
    )
    .join("");

  const closeNote =
    autoClose > 0 && groups[1].items.length
      ? `<p style="margin:16px 0 0;font-size:13px;color:#52525b">Resolved tickets close automatically ${autoClose} ${autoClose === 1 ? "day" : "days"} after they are resolved.</p>`
      : "";

  return {
    subject: tickets.length === 1 ? "1 ticket is waiting for you" : `${tickets.length} tickets are waiting for you`,
    html: layout(`Hello ${name ?? ""}`.trim() + ",", `<p style="margin:0">These tickets need your attention:</p>${htmlGroups}${closeNote}`, {
      label: "View my tickets",
      url: `${appUrl}/tickets`,
    }),
    text:
      `Hello ${name ?? ""},\n\nThese tickets need your attention:\n` +
      groups
        .filter((group) => group.items.length)
        .map((group) => `\n${STATUS[group.status]}:\n` + group.items.map((t) => `- ${t.reference} — ${t.title} (${t.system})`).join("\n"))
        .join("\n") +
      `\n\n${appUrl}/tickets`,
  };
}

// ---------------------------------------------------------------------------
// Ticket events (step 8), like the Laravel notifications
// ---------------------------------------------------------------------------

const STATUS_LABELS: Record<string, string> = {
  open: "Open",
  acknowledged: "Acknowledged",
  in_progress: "In Progress",
  pending_client: "Pending Client",
  resolved: "Resolved",
  closed: "Closed",
  reopened: "Reopened",
};

/** Subject "[TKT-…] heading", then the ticket summary every event email starts with. */
function ticketEmail(
  data: Record<string, unknown>,
  appUrl: string,
  heading: string,
  lines: string[],
  quote?: unknown,
  button = "View ticket",
  // Where the button leads; the ticket itself unless an email points elsewhere.
  reference: unknown = data.reference,
): Rendered {
  const url = `${appUrl}/tickets/${reference}`;
  const summary = `${PRIORITY[String(data.priority)] ?? data.priority} · ${STATUS_LABELS[String(data.status)] ?? data.status}`;

  return {
    subject: `[${data.reference}] ${heading}`,
    html: layout(
      heading,
      `<p style="margin:0 0 4px"><strong>${escape(data.reference)}</strong> — ${escape(data.title)}</p>
       <p style="margin:0 0 16px;color:#52525b;font-size:14px">${escape(data.system)} · ${escape(summary)}</p>
       ${lines.map((line) => `<p style="margin:0 0 8px">${escape(line)}</p>`).join("")}
       ${quote ? `<blockquote style="margin:12px 0 0;padding:8px 12px;border-left:3px solid #d4d4d8;color:#3f3f46;white-space:pre-line">${escape(quote)}</blockquote>` : ""}`,
      { label: button, url },
    ),
    text: [heading, "", `${data.reference} — ${data.title}`, `${data.system} · ${summary}`, "", ...lines, ...(quote ? ["", `> ${quote}`] : []), "", url].join("\n"),
  };
}

function ticketCreated(data: Record<string, unknown>, appUrl: string): Rendered {
  return ticketEmail(data, appUrl, "New ticket submitted", [
    `Reported by ${data.reporter} (${data.company}).`,
    `First response due ${when(data.response_due_at)}.`,
  ]);
}

function ticketAssigned(data: Record<string, unknown>, appUrl: string): Rendered {
  return ticketEmail(data, appUrl, "A ticket was assigned to you", [
    `${data.actor ?? "Someone"} assigned it to you. Resolution due ${when(data.resolution_due_at)}.`,
  ]);
}

const FIX_TYPES: Record<string, string> = { code_change: "Code change", data_fix: "Data fix", not_related: "Not related" };

function statusChanged(data: Record<string, unknown>, appUrl: string): Rendered {
  const fix = FIX_TYPES[String(data.resolution_type)];
  const lines = [
    `${data.actor ?? "The team"} changed the status from ${STATUS_LABELS[String(data.from)]} to ${STATUS_LABELS[String(data.to)]}${fix && ["resolved", "closed"].includes(String(data.to)) ? ` (${fix})` : ""}.`,
  ];

  // The extra nudge only makes sense to the client.
  if (data.for_client && data.to === "resolved") lines.push("Please check the fix, then confirm or reopen the ticket.");
  if (data.for_client && data.to === "pending_client") lines.push("We need more information from you to continue.");

  return ticketEmail(data, appUrl, "Ticket status updated", lines);
}

function newComment(data: Record<string, unknown>, appUrl: string): Rendered {
  const heading = data.internal ? "New internal note" : data.from_client ? `New reply from ${data.author}` : "New reply on your ticket";
  return ticketEmail(data, appUrl, heading, [`${data.author} wrote:`], data.excerpt, "View conversation");
}

function newWorkLog(data: Record<string, unknown>, appUrl: string): Rendered {
  return ticketEmail(data, appUrl, "New work log entry on your ticket", [`${data.author} logged:`], data.excerpt);
}

// Laravel's TicketMerged: the reporter of a duplicate follows the other ticket now.
function ticketMerged(data: Record<string, unknown>, appUrl: string): Rendered {
  const into = String(data.into_reference);
  // The button leads to the ticket that carries the work, not the closed duplicate.
  return ticketEmail(
    data,
    appUrl,
    "Ticket merged",
    [
      `Your report describes the same issue as ${into} (${data.into_title}), so we have merged it there to work on it in one place.`,
      `You will receive updates on ${into} from now on.`,
    ],
    undefined,
    `Follow ${into}`,
    into,
  );
}

export function render(email: OutboxEmail, appUrl: string): Rendered {
  switch (email.template) {
    case "sla_alert":
      return slaAlert(email.data, appUrl);
    case "client_reminder":
      return clientReminder(email.data, email.to_name, appUrl);
    case "ticket_created":
      return ticketCreated(email.data, appUrl);
    case "ticket_assigned":
      return ticketAssigned(email.data, appUrl);
    case "status_changed":
      return statusChanged(email.data, appUrl);
    case "new_comment":
      return newComment(email.data, appUrl);
    case "new_work_log":
      return newWorkLog(email.data, appUrl);
    case "ticket_merged":
      return ticketMerged(email.data, appUrl);
    default:
      throw new Error(`Unknown email template "${email.template}"`);
  }
}
