import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRightLeft,
  Bell,
  CircleDot,
  CircleX,
  Flag,
  Hand,
  Lock,
  MessageCircleMore,
  PlusCircle,
  Trash2,
  TriangleAlert,
  UserRound,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { AttachmentList, type Attachment } from "@/components/attachment-list";
import { Callout, ColorBadge, DetailRow, Notice, PageHeader, SectionHeading, UserAvatar } from "@/components/app-ui";
import { SlaPanel } from "@/components/sla-panel";
import { ConfirmButton, SubmitButton } from "@/components/submit-button";
import { PriorityBadge, SlaBadge, StatusBadge } from "@/components/ticket-badges";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { cleanHtml } from "@/lib/sanitize";
import { createClient } from "@/lib/supabase/server";
import { CATEGORY_LABELS, describeActivity, ENVIRONMENT_LABELS, formatDateTime, timeAgo } from "@/lib/tickets";
import { assignToMe, deleteComment, deleteWorkLog } from "./actions";
import { ManageForm, ReplyForm, ResolutionPanel, WorkLogForm } from "./ticket-forms";

export async function generateMetadata({ params }: PageProps<"/tickets/[reference]">): Promise<Metadata> {
  const { reference } = await params;
  return { title: decodeURIComponent(reference) };
}

/** Icons for the timeline's small status entries, like TicketActivity::icon(). */
const ACTIVITY_ICONS: Record<string, LucideIcon> = {
  created: PlusCircle,
  status_changed: ArrowRightLeft,
  priority_changed: Flag,
  assigned: UserRound,
  auto_closed: Lock,
  response_breached: CircleX,
  resolution_breached: CircleX,
  at_risk: TriangleAlert,
};

export default async function TicketPage({ params, searchParams }: PageProps<"/tickets/[reference]">) {
  const { reference: rawReference } = await params;
  const { submitted, tab, files_failed: filesFailed } = await searchParams;
  const reference = decodeURIComponent(rawReference);

  const user = await getCurrentUser();
  const staff = isStaff(user);
  const supabase = await createClient();

  const { data: ticket } = await supabase
    .from("tickets")
    .select(
      `*, sla_state, resolution_progress,
       project:projects(name),
       company:companies(name),
       reporter:profiles!tickets_reporter_id_fkey(name),
       assignee:profiles!tickets_assignee_id_fkey(name)`,
    )
    .eq("reference", reference)
    .maybeSingle();

  // A ticket this user may not see looks exactly like one that does not
  // exist: RLS returns no row, so they get a 404 either way.
  if (!ticket) {
    notFound();
  }

  // Everything else about the ticket, fetched in parallel. RLS hides internal
  // notes and staff-only timeline entries from clients by itself.
  const [{ data: comments }, { data: activities }, { data: workLogs }, { data: staffList }, { data: attachments }, { data: policy }, { count: officeDays }] = await Promise.all([
    supabase
      .from("ticket_comments")
      .select("id, body, is_internal, created_at, user_id, author:profiles(name, role)")
      .eq("ticket_id", ticket.id)
      .order("created_at"),
    supabase
      .from("ticket_activities")
      .select("id, type, properties, created_at, actor:profiles(name)")
      .eq("ticket_id", ticket.id)
      .order("created_at"),
    supabase
      .from("ticket_work_logs")
      .select("id, body, created_at, user_id, author:profiles(name)")
      .eq("ticket_id", ticket.id)
      .order("created_at", { ascending: false }),
    staff
      ? supabase.from("profiles").select("id, name").in("role", ["admin", "internal"]).eq("is_active", true).order("name")
      : Promise.resolve({ data: [] }),
    // RLS leaves out files on internal notes for clients.
    supabase
      .from("ticket_attachments")
      .select("id, display_name, mime_type, size, comment_id, work_log_id")
      .eq("ticket_id", ticket.id)
      .order("sequence"),
    supabase.from("sla_policies").select("response_minutes, resolution_minutes, business_hours").eq("priority", ticket.priority).single(),
    supabase.from("business_hours").select("weekday", { count: "exact", head: true }),
  ]);

  // Group the files by what they belong to.
  const filesOf = (match: (attachment: NonNullable<typeof attachments>[number]) => boolean): Attachment[] =>
    (attachments ?? []).filter(match);

  // One timeline from two tables. At the same moment, the reply comes before
  // the status change it caused.
  const timeline = [
    ...(comments ?? []).map((comment) => ({ kind: "comment" as const, at: comment.created_at, order: 0, comment })),
    ...(activities ?? []).map((activity) => ({ kind: "activity" as const, at: activity.created_at, order: 1, activity })),
  ].sort((a, b) => a.at.localeCompare(b.at) || a.order - b.order);

  const showWorkLog = tab === "work-log";
  const ref = { ticketId: ticket.id, reference: ticket.reference };
  const ticketFiles = filesOf((a) => !a.comment_id && !a.work_log_id);

  return (
    <>
      {submitted && <Notice>Ticket {ticket.reference} submitted. We will respond shortly.</Notice>}
      {filesFailed && (
        <Notice tone="error">
          {filesFailed === "1" ? "1 file" : `${filesFailed} files`} could not be uploaded. You can attach them again in a reply.
        </Notice>
      )}

      <PageHeader
        breadcrumbs={[
          { label: user.isClientAdmin ? "Company Tickets" : user.role === "client" ? "My Tickets" : "Tickets", href: "/tickets" },
          { label: ticket.reference },
        ]}
        title={ticket.title}
        description={
          <span className="mt-1 flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="font-mono">
              {ticket.reference}
            </Badge>
            <StatusBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
            <SlaBadge state={ticket.sla_state} prefix="SLA: " />
          </span>
        }
        actions={
          staff &&
          ticket.assignee_id !== user.id && (
            <form action={assignToMe.bind(null, ticket.id, ticket.reference)}>
              <SubmitButton variant="outline" pendingText="Assigning…">
                <Hand data-icon="inline-start" /> Assign to me
              </SubmitButton>
            </form>
          )
        }
      />

      {!staff && ticket.status === "resolved" && <ResolutionPanel {...ref} />}

      {!staff && ticket.status === "pending_client" && (
        <Callout color="orange" icon={MessageCircleMore} title="We need your input">
          Please reply below with the requested information. The ticket goes back to our team automatically when you reply.
        </Callout>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main column */}
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
          <Card>
            <CardContent className="flex flex-col gap-5">
              <div className="flex items-center gap-3">
                <UserAvatar name={ticket.reporter?.name} />
                <div>
                  <div className="font-medium">{ticket.reporter?.name}</div>
                  <div className="text-sm text-muted-foreground">
                    reported {timeAgo(ticket.created_at)} · {formatDateTime(ticket.created_at)}
                  </div>
                </div>
              </div>

              <div>
                <h2 className="mb-1 text-sm font-medium">Description</h2>
                {/* Plain text, shown with its line breaks. React escapes it, so no HTML can sneak in. */}
                <p className="text-sm whitespace-pre-line text-muted-foreground">{ticket.description}</p>
              </div>

              {ticket.steps_to_reproduce && (
                <div>
                  <h2 className="mb-1 text-sm font-medium">Steps to reproduce</h2>
                  <p className="rounded-lg bg-muted p-3 font-mono text-sm whitespace-pre-line">{ticket.steps_to_reproduce}</p>
                </div>
              )}

              {ticketFiles.length > 0 && (
                <div>
                  <h2 className="mb-2 text-sm font-medium">Attachments</h2>
                  <AttachmentList reference={ticket.reference} attachments={ticketFiles} />
                </div>
              )}
            </CardContent>
          </Card>

          {/* Tabs as links: the chosen tab lives in the URL (?tab=work-log). */}
          <nav className="flex gap-4 border-b" aria-label="Ticket sections">
            <TabLink href={`/tickets/${ticket.reference}`} active={!showWorkLog}>
              Activity
            </TabLink>
            <TabLink href={`/tickets/${ticket.reference}?tab=work-log`} active={showWorkLog}>
              Work Log
              {workLogs?.length ? <ColorBadge color="green">{workLogs.length}</ColorBadge> : null}
            </TabLink>
          </nav>

          {showWorkLog ? (
            <section className="flex flex-col gap-6">
              {workLogs?.length ? (
                <ol>
                  {workLogs.map((entry) => (
                    <TimelineItem key={entry.id} indicator={<UserAvatar name={entry.author?.name} size="sm" color="violet" className="rounded-full after:rounded-full *:rounded-full" />}>
                      <EntryHeader name={entry.author?.name} at={entry.created_at}>
                        {staff && entry.user_id === user.id && (
                          <form action={deleteWorkLog.bind(null, entry.id, ticket.reference)} className="ml-auto">
                            <DeleteButton title="Delete entry?" message="This work log entry and its attachments will be permanently deleted." />
                          </form>
                        )}
                      </EntryHeader>
                      <Card size="sm" className="mt-2">
                        {/* Cleaned again right before display, so stored HTML can never run scripts. */}
                        <CardContent className="prose-content text-sm" dangerouslySetInnerHTML={{ __html: cleanHtml(entry.body) }} />
                      </Card>
                      {filesOf((a) => a.work_log_id === entry.id).length > 0 && (
                        <div className="mt-2">
                          <AttachmentList reference={ticket.reference} attachments={filesOf((a) => a.work_log_id === entry.id)} />
                        </div>
                      )}
                    </TimelineItem>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted-foreground">No work log entries yet.</p>
              )}

              {staff && <WorkLogForm {...ref} />}
            </section>
          ) : (
            <section className="flex flex-col gap-6">
              <ol>
                {timeline.map((item) =>
                  item.kind === "activity" ? (
                    <TimelineItem
                      key={`a${item.activity.id}`}
                      indicator={<ActivityIcon type={item.activity.type} />}
                      compact
                    >
                      <div className="flex flex-wrap items-baseline gap-x-1 text-sm">
                        <span className="font-medium">{item.activity.actor?.name ?? "System"}</span>
                        <span className="text-muted-foreground">{describeActivity(item.activity.type, item.activity.properties)}</span>
                        <When at={item.activity.created_at} prefix="· " />
                      </div>
                    </TimelineItem>
                  ) : (
                    <TimelineItem
                      key={`c${item.comment.id}`}
                      indicator={
                        <UserAvatar
                          name={item.comment.author?.name}
                          size="sm"
                          color={item.comment.author?.role !== "client" ? "sky" : undefined}
                          className="rounded-full after:rounded-full *:rounded-full"
                        />
                      }
                    >
                      <EntryHeader name={item.comment.author?.name} at={item.comment.created_at}>
                        {item.comment.author?.role !== "client" && (
                          <ColorBadge color="sky" icon={Wrench}>
                            Support team
                          </ColorBadge>
                        )}
                        {item.comment.is_internal && (
                          <ColorBadge color="amber" icon={Lock}>
                            Internal note
                          </ColorBadge>
                        )}
                        {staff && item.comment.user_id === user.id && (
                          <form action={deleteComment.bind(null, item.comment.id, ticket.reference)} className="ml-auto">
                            <DeleteButton
                              title="Delete entry?"
                              message={
                                item.comment.is_internal
                                  ? "This internal note and its attachments will be permanently deleted."
                                  : "This reply and its attachments will be permanently deleted."
                              }
                            />
                          </form>
                        )}
                      </EntryHeader>
                      <Card size="sm" className={cn("mt-2", item.comment.is_internal && "bg-amber-50 ring-amber-200 dark:bg-amber-400/10 dark:ring-amber-400/30")}>
                        <CardContent className="text-sm whitespace-pre-line">{item.comment.body}</CardContent>
                      </Card>
                      {filesOf((a) => a.comment_id === item.comment.id).length > 0 && (
                        <div className="mt-2">
                          <AttachmentList reference={ticket.reference} attachments={filesOf((a) => a.comment_id === item.comment.id)} />
                        </div>
                      )}
                    </TimelineItem>
                  ),
                )}
              </ol>

              {/* What the person can do next depends on who they are and the status. */}
              {!staff && ticket.status === "closed" ? (
                <Callout icon={Lock}>
                  This ticket is closed. Please{" "}
                  <Link href="/tickets/new" className="font-medium">
                    open a new ticket
                  </Link>{" "}
                  if the problem comes back.
                </Callout>
              ) : !staff && ticket.status === "resolved" ? null : (
                <ReplyForm {...ref} staff={staff} />
              )}
            </section>
          )}
        </div>

        {/* Sidebar */}
        <div className="flex min-w-0 flex-col gap-6">
          <SlaPanel ticket={ticket} targets={policy} officeHoursOnly={Boolean(policy?.business_hours && officeDays)} />

          {staff && (
            <Card>
              <CardContent className="flex flex-col gap-4">
                <SectionHeading>Manage</SectionHeading>
                <ManageForm
                  {...ref}
                  status={ticket.status}
                  priority={ticket.priority}
                  assigneeId={ticket.assignee_id}
                  staffList={staffList ?? []}
                />
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent>
              <SectionHeading className="mb-4">Details</SectionHeading>
              <dl className="flex flex-col gap-3">
                {staff && <DetailRow label="Client">{ticket.company?.name}</DetailRow>}
                <DetailRow label="System">{ticket.project?.name}</DetailRow>
                <DetailRow label="Type">{CATEGORY_LABELS[ticket.category]}</DetailRow>
                <DetailRow label="Environment">{ENVIRONMENT_LABELS[ticket.environment]}</DetailRow>
                <DetailRow label="Reporter">{ticket.reporter?.name}</DetailRow>
                <DetailRow label="Assignee">{ticket.assignee?.name ?? "Unassigned"}</DetailRow>
                <DetailRow label="Opened">{formatDateTime(ticket.created_at)}</DetailRow>
                <DetailRow label="Last update">{timeAgo(ticket.updated_at)}</DetailRow>
                {ticket.closed_at && <DetailRow label="Closed">{formatDateTime(ticket.closed_at)}</DetailRow>}
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

/** One <flux:timeline.item>: an indicator on a vertical line, content beside it. */
function TimelineItem({ indicator, compact = false, children }: { indicator: ReactNode; compact?: boolean; children: ReactNode }) {
  return (
    <li className="relative flex gap-3 pb-6 last:pb-0">
      {/* The connecting line, hidden after the last entry. */}
      <span className="absolute top-7 bottom-1 left-3 w-px bg-border [li:last-child>&]:hidden" aria-hidden />
      <div className={cn("relative flex w-6 shrink-0 justify-center", compact && "pt-0.5")}>{indicator}</div>
      <div className="min-w-0 flex-1">{children}</div>
    </li>
  );
}

function ActivityIcon({ type }: { type: string }) {
  const Icon = ACTIVITY_ICONS[type] ?? (type.includes("remind") ? Bell : CircleDot);
  const tone =
    type === "at_risk"
      ? "bg-amber-100 text-amber-700 dark:bg-amber-400/30 dark:text-amber-200"
      : type.endsWith("_breached")
        ? "bg-red-100 text-red-700 dark:bg-red-400/30 dark:text-red-200"
        : "bg-muted text-muted-foreground";

  return (
    <span className={cn("flex size-5 items-center justify-center rounded-full", tone)}>
      <Icon className="size-3" />
    </span>
  );
}

/** Name, extra badges/buttons, and "3 hours ago" with the exact time on hover. */
function EntryHeader({ name, at, children }: { name: string | undefined; at: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="font-medium">{name}</span>
      <When at={at} />
      {children}
    </div>
  );
}

function When({ at, prefix = "" }: { at: string; prefix?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <time dateTime={at} className="text-muted-foreground">
          {prefix}
          {timeAgo(at)}
        </time>
      </TooltipTrigger>
      <TooltipContent>{formatDateTime(at)}</TooltipContent>
    </Tooltip>
  );
}

function DeleteButton({ title, message }: { title: string; message: string }) {
  return (
    <ConfirmButton
      variant="ghost"
      size="icon-xs"
      title={title}
      message={message}
      confirmText="Delete"
      aria-label="Delete"
      className="opacity-50 hover:opacity-100 focus-visible:opacity-100"
    >
      <Trash2 />
    </ConfirmButton>
  );
}

function TabLink({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      scroll={false}
      className={cn(
        "-mb-px flex items-center gap-2 border-b-2 px-1 pb-2.5 text-sm font-medium transition-colors",
        active ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </Link>
  );
}
