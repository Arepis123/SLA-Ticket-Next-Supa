import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { ColorBadge } from "@/components/app-ui";
import { PriorityBadge, StatusBadge } from "@/components/ticket-badges";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMinutes, SLA_COLORS, SLA_LABELS, type SlaState } from "@/lib/sla";
import { PRIORITIES, STATUS_LABELS, type TicketPriority, type TicketStatus } from "@/lib/tickets";

/*
 * Building blocks of the User Manual (Laravel's manual partials): sections
 * that open and close, step lists, and the tables that read live settings.
 */

export type ManualData = {
  policies: { priority: TicketPriority; response_minutes: number; resolution_minutes: number; business_hours: boolean }[];
  officeHours: string;
  usesOfficeHours: boolean;
  settings: { timezone: string; at_risk_threshold: number; auto_close_days: number; reminder_times: string[] };
};

/** A list of sections where each opens on its own (<flux:accordion>). Native <details>, so no JavaScript. */
export function Sections({ children }: { children: ReactNode }) {
  return <Card className="gap-0 divide-y py-0">{children}</Card>;
}

export function Section({ title, open = false, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group px-6">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="flex flex-col gap-2 pb-6 text-sm text-muted-foreground [&_strong]:font-medium [&_strong]:text-foreground">{children}</div>
    </details>
  );
}

export function Steps({ bullets = false, children }: { bullets?: boolean; children: ReactNode }) {
  const List = bullets ? "ul" : "ol";
  return <List className={`my-1 flex flex-col gap-1.5 pl-5 marker:text-muted-foreground/70 ${bullets ? "list-disc" : "list-decimal"}`}>{children}</List>;
}

export function Heading({ children }: { children: ReactNode }) {
  return <h3 className="mt-3 text-sm font-medium text-foreground">{children}</h3>;
}

function SimpleTable({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            {head.map((cell) => (
              <TableHead key={cell}>{cell}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, index) => (
            <TableRow key={index}>
              {row.map((cell, column) => (
                <TableCell key={column} className="whitespace-normal">
                  {cell}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** Live SLA targets, read from the policies an admin has set. */
export function SlaTargets({ data }: { data: ManualData }) {
  return (
    <>
      <SimpleTable
        head={["Priority", "Use it when", "First response within", "Fixed within", "Counted"]}
        rows={PRIORITIES.map((priority) => {
          const policy = data.policies.find((row) => row.priority === priority.value);
          return [
            <PriorityBadge key="badge" priority={priority.value} />,
            priority.description,
            <strong key="response">{policy ? formatMinutes(policy.response_minutes) : "—"}</strong>,
            <strong key="resolution">{policy ? formatMinutes(policy.resolution_minutes) : "—"}</strong>,
            policy?.business_hours && data.usesOfficeHours ? "Office hours" : "24/7",
          ];
        })}
      />
      {data.usesOfficeHours && data.policies.some((policy) => policy.business_hours) && (
        <p className="mt-1">
          Office hours are {data.officeHours} ({data.settings.timezone} time), except public holidays. Outside them, the clock of an office-hours priority does
          not run.
        </p>
      )}
    </>
  );
}

const STATUS_MEANINGS: Record<TicketStatus, [string, string]> = {
  open: ["Submitted and waiting for the support team to pick it up.", "Running"],
  acknowledged: ["The team has seen the ticket and will start on it.", "Running"],
  in_progress: ["Someone is actively working on the fix.", "Running"],
  pending_client: ["The team needs more information from the client before continuing.", "Paused"],
  resolved: ["A fix has been delivered and is waiting for the client to confirm.", "Stopped"],
  closed: ["Finished. The client confirmed the fix, or did not respond in time.", "Stopped"],
  reopened: ["The client reported the fix did not work, so the team is working on it again.", "Running"],
};

export function Statuses() {
  return (
    <SimpleTable
      head={["Status", "What it means", "SLA clock"]}
      rows={(Object.keys(STATUS_LABELS) as TicketStatus[]).map((status) => [<StatusBadge key="badge" status={status} />, ...STATUS_MEANINGS[status]])}
    />
  );
}

export function SlaStates({ data }: { data: ManualData }) {
  const meanings: Record<SlaState, string> = {
    on_track: "The ticket is open and there is still time left.",
    at_risk: `The ticket is open and ${data.settings.at_risk_threshold}% or more of the allowed time has been used.`,
    breached: "The deadline was missed: the ticket is still open past its deadline, the first reply was late, or it was fixed late.",
    paused: "The ticket is waiting on the client, so the clock is stopped.",
    met: "The ticket was fixed within the deadline.",
  };

  return (
    <SimpleTable
      head={["Badge", "What it means"]}
      rows={(Object.keys(SLA_LABELS) as SlaState[]).map((state) => [
        <ColorBadge key="badge" color={SLA_COLORS[state]}>
          {SLA_LABELS[state]}
        </ColorBadge>,
        meanings[state],
      ])}
    />
  );
}

export function EmailSettings() {
  return (
    <>
      <Heading>Choosing which emails you get</Heading>
      <p>Every email is on to start with. You can turn each kind off or back on by itself:</p>
      <Steps>
        <li>Click your name at the bottom of the sidebar, choose Settings, then Notifications.</li>
        <li>Under Email, flip the switch next to each kind of email you do or do not want, then click Save.</li>
      </Steps>
      <Steps bullets>
        <li>The list only shows the emails your role can receive.</li>
        <li>The choice is saved to your account, so it applies wherever you sign in.</li>
        <li>Sign-in emails, such as password reset links, are always sent.</li>
      </Steps>
    </>
  );
}

export function Settings({ children }: { children?: ReactNode }) {
  return (
    <Steps bullets>
      <li>Click your name at the bottom of the sidebar and choose Settings to change your name or choose which emails you receive. Choose “Change password” in the same menu to set a new password.</li>
      <li>
        Under Settings → Appearance you can switch between light and dark mode and make the text larger or smaller. Your text size is saved to your account and follows
        you to every device; light and dark mode are set separately on each device.
      </li>
      {children}
    </Steps>
  );
}
