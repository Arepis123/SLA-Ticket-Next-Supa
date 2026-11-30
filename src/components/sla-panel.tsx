import { Pause } from "lucide-react";
import { ColorProgress, SectionHeading } from "@/components/app-ui";
import { SlaBadge } from "@/components/ticket-badges";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { countdown, formatMinutes, slaClock } from "@/lib/sla";
import { formatDateTime } from "@/lib/tickets";

type SlaTicket = {
  status: string;
  created_at: string;
  response_due_at: string;
  resolution_due_at: string;
  first_responded_at: string | null;
  resolved_at: string | null;
  paused_at: string | null;
  sla_state: string | null;
  resolution_progress: number | null;
};

/** The ticket page's "Service level" card: state, time left, how far along, and the four key dates. */
export function SlaPanel({
  ticket,
  targets,
  officeHoursOnly,
}: {
  ticket: SlaTicket;
  targets: { response_minutes: number; resolution_minutes: number } | null;
  officeHoursOnly: boolean;
}) {
  const finished = ticket.status === "resolved" || ticket.status === "closed";
  // While paused, time stands still at the moment it paused.
  const clock = slaClock(ticket);
  const progress = Math.min(100, ticket.resolution_progress ?? 0);
  const breached = ticket.sla_state === "breached";
  const responseLate = ticket.first_responded_at
    ? new Date(ticket.first_responded_at) > new Date(ticket.response_due_at)
    : clock > new Date(ticket.response_due_at);

  const dates = [
    { label: "Response due", value: formatDateTime(ticket.response_due_at) },
    {
      label: "First response",
      value: ticket.first_responded_at ? formatDateTime(ticket.first_responded_at) : responseLate ? "Overdue" : "Pending",
      late: responseLate,
    },
    { label: "Resolution due", value: formatDateTime(ticket.resolution_due_at) },
    { label: "Resolved", value: ticket.resolved_at ? formatDateTime(ticket.resolved_at) : "—" },
  ];

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <SectionHeading>Service level</SectionHeading>
          <SlaBadge state={ticket.sla_state} />
        </div>

        <div className="text-sm">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Resolution</span>
            <span className={cn("font-medium", breached && !finished && "text-red-600 dark:text-red-400")}>
              {finished ? "Done" : countdown(ticket.resolution_due_at, clock)}
            </span>
          </div>
          <ColorProgress
            value={progress}
            color={breached ? "red" : ticket.sla_state === "at_risk" ? "amber" : "green"}
            label="Share of the resolution time used"
          />
          <div className="mt-1 text-muted-foreground">{Math.round(ticket.resolution_progress ?? 0)}% of the time used</div>

          {ticket.paused_at && !finished && (
            <div className="mt-1 flex items-center gap-1 text-muted-foreground">
              <Pause className="size-3.5" /> Clock paused while waiting on client
            </div>
          )}
          {officeHoursOnly && <div className="mt-1 text-muted-foreground">Counted in office hours only.</div>}
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          {dates.map((date) => (
            <div key={date.label}>
              <dt className="text-muted-foreground">{date.label}</dt>
              <dd className={cn("font-medium", date.late && "text-red-600 dark:text-red-400")}>{date.value}</dd>
            </div>
          ))}
        </dl>

        {targets && (
          <p className="text-xs text-muted-foreground">
            Target: first response within {formatMinutes(targets.response_minutes)}, fix within {formatMinutes(targets.resolution_minutes)}.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
