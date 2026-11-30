import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { csvDateTime, csvLine, exportFilename, filtersFrom, loadReportTickets, resolutionMinutes } from "@/lib/reports";
import { SLA_LABELS, isSlaState } from "@/lib/sla";
import { createClient } from "@/lib/supabase/server";
import { CATEGORY_LABELS, PRIORITY_LABELS, STATUS_LABELS, type TicketCategory, type TicketPriority, type TicketStatus } from "@/lib/tickets";

/**
 * The report's tickets as a CSV file, one row per ticket, for Excel.
 *
 * Route Handlers skip layouts, so the admin layout's check does not cover
 * this URL: it checks for itself.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (user.role !== "admin") {
    return new Response("Not found", { status: 404 });
  }

  const filters = filtersFrom(Object.fromEntries(request.nextUrl.searchParams));
  const tickets = await loadReportTickets(await createClient(), filters);

  const header = [
    "Reference", "Client", "Reported by", "System", "Title", "Category", "Priority", "Status",
    "Assignee", "Opened", "First response", "Response due", "Resolved", "Resolution due",
    "SLA", "Resolution time (minutes)",
  ];

  const lines = tickets.map((ticket) => {
    const minutes = resolutionMinutes(ticket);
    return csvLine([
      ticket.reference,
      ticket.company?.name,
      ticket.reporter?.name,
      ticket.project?.name,
      ticket.title,
      CATEGORY_LABELS[ticket.category as TicketCategory],
      PRIORITY_LABELS[ticket.priority as TicketPriority],
      STATUS_LABELS[ticket.status as TicketStatus],
      ticket.assignee?.name,
      csvDateTime(ticket.created_at),
      csvDateTime(ticket.first_responded_at),
      csvDateTime(ticket.response_due_at),
      csvDateTime(ticket.resolved_at),
      csvDateTime(ticket.resolution_due_at),
      isSlaState(ticket.sla_state) ? SLA_LABELS[ticket.sla_state] : "",
      minutes === null ? "" : Math.round(minutes),
    ]);
  });

  // The byte order mark tells Excel the file is UTF-8, so names like "Aisyah Ramlī" survive.
  return new Response("﻿" + csvLine(header) + lines.join(""), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportFilename(filters, "csv")}"`,
      "Cache-Control": "no-store",
    },
  });
}
