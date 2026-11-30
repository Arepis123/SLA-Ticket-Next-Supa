import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Bug,
  CircleCheck,
  CirclePause,
  CircleX,
  Inbox,
  MessageCircleMore,
  ShieldCheck,
  Smile,
  TriangleAlert,
} from "lucide-react";
import { BarList, Callout, ColorBadge, Notice, PageHeader, SectionHeading, StatCard } from "@/components/app-ui";
import { PriorityBadge, SlaBadge, StatusBadge } from "@/components/ticket-badges";
import { GuidedTour } from "@/components/guided-tour";
import { heatmapStart, TicketHeatmap } from "@/components/ticket-heatmap";
import { TrendChart } from "@/components/trend-chart";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getCurrentUser, isStaff, type CurrentUser } from "@/lib/auth";
import { slaHint } from "@/lib/sla";
import { createClient } from "@/lib/supabase/server";
import { dashboardTour, shouldShowTour } from "@/lib/tours";
import { PRIORITIES, PRIORITY_COLORS, timeAgo, UNRESOLVED_STATUSES } from "@/lib/tickets";

export const metadata: Metadata = { title: "Dashboard" };

type Supabase = Awaited<ReturnType<typeof createClient>>;

const daysAgo = (days: number) => new Date(Date.now() - days * 86400000).toISOString();

/** How many of the timestamps fall on each of the last `days` days, oldest first, in Malaysian time. */
function perDay(timestamps: string[], days: number) {
  const day = (value: Date | string) => new Date(value).toLocaleDateString("en-CA", { timeZone: "Asia/Kuala_Lumpur" });

  return Array.from({ length: days }, (_, index) => {
    const date = new Date(Date.now() - (days - 1 - index) * 86400000);
    return {
      label: date.toLocaleDateString("en-MY", { day: "numeric", month: "short", timeZone: "Asia/Kuala_Lumpur" }),
      value: timestamps.filter((at) => day(at) === day(date)).length,
    };
  });
}

/** When the heatmap starts, as a timestamp to filter created_at by (Malaysian midnight). */
const heatmapFrom = () => `${heatmapStart()}T00:00:00+08:00`;

/** "93%" of tickets resolved in the last 30 days met their deadline, or "—" when none were. */
function compliance(met: number | null, resolved: number | null) {
  return resolved ? `${Math.round(((met ?? 0) / resolved) * 100)}%` : "—";
}

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const { password, tour } = await searchParams;
  const user = await getCurrentUser();
  const supabase = await createClient();
  const showTour = await shouldShowTour("dashboard", tour);

  return (
    <>
      {showTour && <GuidedTour tour="dashboard" steps={dashboardTour(user)} />}
      {password === "updated" && <Notice>Your password has been saved.</Notice>}
      {isStaff(user) ? <StaffDashboard supabase={supabase} /> : <ClientDashboard supabase={supabase} user={user} />}
    </>
  );
}

async function StaffDashboard({ supabase }: { supabase: Supabase }) {
  // head: true asks only for the count, not the rows.
  const count = () => supabase.from("tickets").select("id", { count: "exact", head: true });
  const since30 = daysAgo(30);

  const [unresolved, unassigned, breached, atRisk, pendingClient, resolved30, met30, { data: attention }, { data: open }, { data: recent }, { data: opened }] =
    await Promise.all([
      count().in("status", UNRESOLVED_STATUSES),
      count().in("status", UNRESOLVED_STATUSES).is("assignee_id", null),
      count().in("status", UNRESOLVED_STATUSES).eq("sla_state", "breached"),
      count().in("status", UNRESOLVED_STATUSES).eq("sla_state", "at_risk"),
      count().eq("status", "pending_client"),
      // Merged duplicates are left out, so one issue counts once.
      count().gte("resolved_at", since30).is("merged_into_id", null),
      count().gte("resolved_at", since30).is("merged_into_id", null).eq("sla_state", "met"),
      // Open tickets closest to (or furthest past) their deadline.
      supabase
        .from("tickets")
        .select(
          `reference, title, status, priority, response_due_at, resolution_due_at, first_responded_at, paused_at, resolved_at, sla_state,
           company:companies(name), assignee:profiles!tickets_assignee_id_fkey(name)`,
        )
        .in("status", UNRESOLVED_STATUSES)
        .neq("status", "pending_client")
        .order("resolution_due_at")
        .limit(8),
      supabase.from("tickets").select("priority, project:projects(id, name)").in("status", UNRESOLVED_STATUSES),
      supabase.from("tickets").select("created_at").gte("created_at", daysAgo(14)),
      supabase.from("tickets").select("created_at").gte("created_at", heatmapFrom()),
    ]);

  const byPriority = PRIORITIES.map((priority) => ({
    label: priority.label,
    value: open?.filter((ticket) => ticket.priority === priority.value).length ?? 0,
    color: PRIORITY_COLORS[priority.value],
    href: `/tickets?status=unresolved&priority=${priority.value}`,
  }));

  const systems = new Map<number, { label: string; value: number; href: string }>();
  for (const ticket of open ?? []) {
    if (!ticket.project) continue;
    const entry = systems.get(ticket.project.id) ?? { label: ticket.project.name, value: 0, href: `/tickets?status=unresolved&system=${ticket.project.id}` };
    entry.value++;
    systems.set(ticket.project.id, entry);
  }
  const bySystem = [...systems.values()].sort((a, b) => b.value - a.value).slice(0, 6);

  const trend = perDay(recent?.map((ticket) => ticket.created_at) ?? [], 14);

  return (
    <>
      <PageHeader title="SLA Dashboard" description="Live status of bug fixes across all client systems." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Open tickets"
          value={unresolved.count ?? 0}
          hint={`${unassigned.count ?? 0} unassigned`}
          icon={Inbox}
          color="sky"
          href="/tickets?status=unresolved"
        />
        <StatCard
          label="SLA breached"
          value={breached.count ?? 0}
          hint="Open tickets past their target"
          icon={CircleX}
          color="red"
          href="/tickets?status=unresolved&sla=breached"
        />
        <StatCard
          label="At risk"
          value={atRisk.count ?? 0}
          hint="Close to the deadline"
          icon={TriangleAlert}
          color="amber"
          href="/tickets?status=unresolved&sla=at_risk"
        />
        <StatCard
          label="SLA compliance (30d)"
          value={compliance(met30.count, resolved30.count)}
          hint={`${resolved30.count ?? 0} ${resolved30.count === 1 ? "ticket" : "tickets"} resolved`}
          icon={ShieldCheck}
          color="green"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard
          label="Waiting on client"
          value={pendingClient.count ?? 0}
          hint="SLA clock paused"
          icon={CirclePause}
          color="orange"
          href="/tickets?status=pending_client"
        />
        <StatCard
          label="Unassigned"
          value={unassigned.count ?? 0}
          hint="Nobody is working on these yet"
          icon={MessageCircleMore}
          color="violet"
          href="/tickets?status=unresolved&assignee=unassigned"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Needs attention</CardTitle>
            <CardAction>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/tickets?status=unresolved&sort=due">
                  All open <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            {attention?.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ticket</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Assignee</TableHead>
                    <TableHead>SLA</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {attention.map((ticket) => (
                    <TableRow key={ticket.reference}>
                      <TableCell className="max-w-72">
                        <Link href={`/tickets/${ticket.reference}`} className="block truncate font-medium hover:underline">
                          {ticket.title}
                        </Link>
                        <div className="truncate text-muted-foreground">
                          {ticket.reference} · {ticket.company?.name}
                        </div>
                      </TableCell>
                      <TableCell>
                        <PriorityBadge priority={ticket.priority} />
                      </TableCell>
                      <TableCell>
                        {ticket.assignee ? (
                          ticket.assignee.name
                        ) : (
                          <ColorBadge color="red" outline>
                            Unassigned
                          </ColorBadge>
                        )}
                      </TableCell>
                      <TableCell>
                        <SlaBadge state={ticket.sla_state} />
                        <div className="mt-1 text-muted-foreground">{slaHint(ticket)}</div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="py-10 text-center text-sm text-muted-foreground">
                <Smile className="mx-auto mb-2 size-10 text-green-500" />
                Nothing waiting on your team. Nice work!
              </div>
            )}
          </CardContent>
        </Card>

        <div className="flex flex-col gap-6">
          <Card>
            <CardContent>
              <SectionHeading className="mb-4">Open by priority</SectionHeading>
              <BarList items={byPriority} />
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <SectionHeading className="mb-4">Open by system</SectionHeading>
              <BarList items={bySystem} empty="No open tickets." />
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardContent>
          <SectionHeading>Tickets opened — last 14 days</SectionHeading>
          <TrendChart data={trend} valueLabel="Tickets opened" />
        </CardContent>
      </Card>

      <TicketHeatmap createdAt={opened?.map((ticket) => ticket.created_at) ?? []} />
    </>
  );
}

async function ClientDashboard({ supabase, user }: { supabase: Supabase; user: CurrentUser }) {
  // Every count is limited by RLS to the tickets this user may see.
  const count = () => supabase.from("tickets").select("id", { count: "exact", head: true });
  const since30 = daysAgo(30);

  const [unresolved, pendingClient, awaitingConfirmation, resolved30, met30, { data: recent }, { data: opened }] = await Promise.all([
    count().in("status", UNRESOLVED_STATUSES),
    count().eq("status", "pending_client"),
    count().eq("status", "resolved"),
    count().gte("resolved_at", since30).is("merged_into_id", null),
    count().gte("resolved_at", since30).is("merged_into_id", null).eq("sla_state", "met"),
    supabase
      .from("tickets")
      .select("reference, title, status, priority, updated_at, sla_state, project:projects(name)")
      .order("updated_at", { ascending: false })
      .limit(5),
    // Client admins see the whole company's heatmap; RLS limits it to their company.
    user.isClientAdmin ? supabase.from("tickets").select("created_at").gte("created_at", heatmapFrom()) : Promise.resolve({ data: null }),
  ]);

  const waiting = pendingClient.count ?? 0;
  const toVerify = awaitingConfirmation.count ?? 0;

  return (
    <>
      <PageHeader
        title={`Welcome, ${user.name}`}
        description={user.company?.name}
        actions={
          <Button asChild data-tour="report-bug">
            <Link href="/tickets/new">
              <Bug data-icon="inline-start" /> Report a bug
            </Link>
          </Button>
        }
      />

      <div data-tour="notices" className="flex flex-col gap-4 empty:hidden">
      {waiting > 0 && (
        <Callout color="orange" icon={MessageCircleMore} title={waiting === 1 ? "1 ticket is waiting for your reply" : `${waiting} tickets are waiting for your reply`}>
          Our team needs more information to continue. <Link href="/tickets?status=pending_client">View tickets</Link>
        </Callout>
      )}

      {toVerify > 0 && (
        <Callout color="green" icon={BadgeCheck} title={toVerify === 1 ? "1 fix is ready for you to verify" : `${toVerify} fixes are ready for you to verify`}>
          Please confirm the fix or reopen the ticket. <Link href="/tickets?status=resolved">Review</Link>
        </Callout>
      )}
      </div>

      <div data-tour="stats" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Open tickets" value={unresolved.count ?? 0} icon={Inbox} color="sky" href="/tickets?status=unresolved" />
        <StatCard label="Waiting for your reply" value={waiting} icon={MessageCircleMore} color="orange" href="/tickets?status=pending_client" />
        <StatCard label="Fixed in last 30 days" value={resolved30.count ?? 0} icon={CircleCheck} color="green" />
        <StatCard label="Resolved within SLA" value={compliance(met30.count, resolved30.count)} icon={ShieldCheck} />
      </div>

      <Card data-tour="recent-tickets">
        <CardHeader>
          <CardTitle>Recent tickets</CardTitle>
          <CardAction>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/tickets">
                View all <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          {recent?.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ticket</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>Updated</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recent.map((ticket) => (
                  <TableRow key={ticket.reference}>
                    <TableCell className="max-w-80">
                      <Link href={`/tickets/${ticket.reference}`} className="block truncate font-medium hover:underline">
                        {ticket.title}
                      </Link>
                      <div className="text-muted-foreground">
                        {ticket.reference} · {ticket.project?.name}
                      </div>
                    </TableCell>
                    <TableCell>
                      <PriorityBadge priority={ticket.priority} />
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={ticket.status} />
                    </TableCell>
                    <TableCell>
                      <SlaBadge state={ticket.sla_state} />
                    </TableCell>
                    <TableCell className="text-muted-foreground">{timeAgo(ticket.updated_at)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="py-10 text-center text-sm text-muted-foreground">
              <Bug className="mx-auto mb-2 size-10 text-muted-foreground/70" />
              You have not reported any issues yet.
            </div>
          )}
        </CardContent>
      </Card>

      {opened && <TicketHeatmap createdAt={opened.map((ticket) => ticket.created_at)} />}
    </>
  );
}
