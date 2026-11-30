import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  ArrowRightLeft,
  Bell,
  CircleDot,
  CircleX,
  Eye,
  Flag,
  Hand,
  LayoutGrid,
  Lock,
  Merge,
  MessageCircleMore,
  PlusCircle,
  Split,
  Tag,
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
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { cleanHtml } from "@/lib/sanitize";
import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import { CATEGORY_LABELS, describeActivity, ENVIRONMENT_LABELS, formatDateTime, RESOLUTION_LABELS, timeAgo } from "@/lib/tickets";
import { assignToMe, deleteComment, deleteWorkLog, unmergeTicket } from "./actions";
import { ManageForm, MergeForm, ReplyForm, ResolutionPanel, SeenTracker, WorkLogForm } from "./ticket-forms";

type EntryType = "comment" | "activity" | "work_log";
type EntryView = { entry_type: string; entry_id: number; user_id: string; seen_at: string; ticket_status: Database["public"]["Enums"]["ticket_status"]; viewer: { name: string } | null };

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
  project_changed: LayoutGrid,
  category_changed: Tag,
  merged_into: Merge,
  merged_from: Merge,
  unmerged: Split,
  duplicate_removed: Split,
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
  const admin = user.role === "admin";
  const merged = ticket.merged_into_id !== null;

  const [
    { data: comments },
    { data: activities },
    { data: workLogs },
    { data: staffList },
    { data: attachments },
    { data: policy },
    { count: officeDays },
    { data: views },
    { data: workLogRead },
    { data: duplicates },
    { data: mergeCandidates },
    { data: systems },
    { data: mergedInto },
  ] = await Promise.all([
    supabase
      .from("ticket_comments")
      .select("id, body, is_internal, created_at, user_id, author:profiles(name, role)")
      .eq("ticket_id", ticket.id)
      .order("created_at"),
    supabase
      .from("ticket_activities")
      .select("id, type, properties, created_at, user_id, actor:profiles(name)")
      .eq("ticket_id", ticket.id)
      .order("created_at")
      .order("id"),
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
    // Who saw which entry. RLS returns only this user's own rows, or everyone's for admins.
    supabase
      .from("ticket_entry_views")
      .select("entry_type, entry_id, user_id, seen_at, ticket_status, viewer:profiles(name)")
      .eq("ticket_id", ticket.id)
      .order("seen_at"),
    supabase.from("ticket_work_log_reads").select("last_read_at").eq("ticket_id", ticket.id).eq("user_id", user.id).maybeSingle(),
    // Duplicate reports merged into this ticket.
    staff
      ? supabase.from("tickets").select("reference, title, reporter:profiles!tickets_reporter_id_fkey(name)").eq("merged_into_id", ticket.id).order("created_at")
      : Promise.resolve({ data: [] }),
    // Tickets this one could be merged into: same client, not closed, not merged themselves.
    staff && !merged
      ? supabase
          .from("tickets")
          .select("id, reference, title")
          .eq("company_id", ticket.company_id)
          .neq("id", ticket.id)
          .is("merged_into_id", null)
          .neq("status", "closed")
          .order("created_at", { ascending: false })
          .limit(200)
      : Promise.resolve({ data: [] }),
    // Systems the ticket can be moved to: the client's active ones, plus the current one.
    staff
      ? supabase.from("projects").select("id, name").eq("company_id", ticket.company_id).or(`is_active.eq.true,id.eq.${ticket.project_id}`).order("name")
      : Promise.resolve({ data: [] }),
    // The ticket a duplicate was merged into. Its reporter may see it (RLS).
    merged
      ? supabase.from("tickets").select("reference, title").eq("id", ticket.merged_into_id!).maybeSingle()
      : Promise.resolve({ data: null }),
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

  // Work log entries by someone else since this user last opened the tab.
  // Opening the tab marks them read; the count shown is from before that.
  const lastRead = workLogRead?.last_read_at;
  const unreadWorkLogs = (workLogs ?? []).filter((entry) => entry.user_id !== user.id && (!lastRead || entry.created_at > lastRead)).length;
  if (showWorkLog && unreadWorkLogs) {
    await supabase.rpc("mark_work_logs_read", { p_ticket_id: ticket.id });
  }

  // Seen tracking: entries this user has not been recorded as seeing (their
  // own are skipped, and nothing is tracked on a closed ticket), and for
  // admins, who saw each entry.
  const seenKey = (type: EntryType, id: number) => `${type}-${id}`;
  const viewsByEntry = new Map<string, EntryView[]>();
  const seenByMe = new Set<string>();
  for (const view of (views ?? []) as EntryView[]) {
    const key = `${view.entry_type}-${view.entry_id}`;
    if (view.user_id === user.id) seenByMe.add(key);
    if (view.user_id !== user.id || admin) viewsByEntry.set(key, [...(viewsByEntry.get(key) ?? []), view]);
  }
  const seenMarker = (type: EntryType, id: number, authorId: string | null) =>
    ticket.status === "closed" || authorId === user.id || seenByMe.has(seenKey(type, id)) ? undefined : seenKey(type, id);
  const seenBy = (type: EntryType, id: number) => (admin ? <SeenBy views={(viewsByEntry.get(seenKey(type, id)) ?? []).filter((view) => view.user_id !== user.id)} /> : null);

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
          !merged &&
          ticket.assignee_id !== user.id && (
            <form action={assignToMe.bind(null, ticket.id, ticket.reference)}>
              <SubmitButton variant="outline" pendingText="Assigning…">
                <Hand data-icon="inline-start" /> Assign to me
              </SubmitButton>
            </form>
          )
        }
      />

      {mergedInto && (
        <Callout
          icon={Merge}
          title={`Merged into ${mergedInto.reference}`}
          actions={
            <>
              <Button size="sm" asChild>
                <Link href={`/tickets/${mergedInto.reference}`}>
                  Open original <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
              {staff && (
                <form action={unmergeTicket.bind(null, ticket.id, ticket.reference)}>
                  <ConfirmButton
                    variant="ghost"
                    size="sm"
                    title="Unmerge this ticket?"
                    message="It will reopen and its SLA clock will resume."
                    confirmText="Unmerge"
                  >
                    <Split data-icon="inline-start" /> Unmerge
                  </ConfirmButton>
                </form>
              )}
            </>
          }
        >
          This report describes the same issue as “{mergedInto.title}”, so the work continues there. Updates on that ticket are sent to you too.
        </Callout>
      )}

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
              {/* New entries since this user last looked; otherwise the total. */}
              {unreadWorkLogs && !showWorkLog ? (
                <ColorBadge color="red">{unreadWorkLogs} new</ColorBadge>
              ) : workLogs?.length ? (
                <ColorBadge color="green">{workLogs.length}</ColorBadge>
              ) : null}
            </TabLink>
          </nav>

          <SeenTracker ticketId={ticket.id}>
          {showWorkLog ? (
            <section className="flex flex-col gap-6">
              {workLogs?.length ? (
                <ol>
                  {workLogs.map((entry) => (
                    <TimelineItem
                      key={entry.id}
                      seen={seenMarker("work_log", entry.id, entry.user_id)}
                      indicator={<UserAvatar name={entry.author?.name} size="sm" color="violet" className="rounded-full after:rounded-full *:rounded-full" />}
                    >
                      <EntryHeader name={entry.author?.name} at={entry.created_at}>
                        {seenBy("work_log", entry.id)}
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

              {staff && !merged && <WorkLogForm {...ref} />}
            </section>
          ) : (
            <section className="flex flex-col gap-6">
              <ol>
                {timeline.map((item) =>
                  item.kind === "activity" ? (
                    <TimelineItem
                      key={`a${item.activity.id}`}
                      seen={seenMarker("activity", item.activity.id, item.activity.user_id)}
                      indicator={<ActivityIcon type={item.activity.type} />}
                      compact
                    >
                      <div className="flex flex-wrap items-baseline gap-x-1 text-sm">
                        <span className="font-medium">{item.activity.actor?.name ?? "System"}</span>
                        <span className="text-muted-foreground">{describeActivity(item.activity.type, item.activity.properties)}</span>
                        <When at={item.activity.created_at} prefix="· " />
                        {seenBy("activity", item.activity.id)}
                      </div>
                    </TimelineItem>
                  ) : (
                    <TimelineItem
                      key={`c${item.comment.id}`}
                      seen={seenMarker("comment", item.comment.id, item.comment.user_id)}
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
                        {seenBy("comment", item.comment.id)}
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
                <ReplyForm {...ref} staff={staff} merged={merged} current={{ status: ticket.status, resolution_type: ticket.resolution_type }} />
              )}
            </section>
          )}
          </SeenTracker>
        </div>

        {/* Sidebar */}
        <div className="flex min-w-0 flex-col gap-6">
          <SlaPanel ticket={ticket} targets={policy} officeHoursOnly={Boolean(policy?.business_hours && officeDays)} />

          {staff && (
            <Card>
              <CardContent className="flex flex-col gap-4">
                <SectionHeading>Manage</SectionHeading>
                {mergedInto ? (
                  <p className="text-sm text-muted-foreground">
                    Status, priority, assignee, system and type are managed on {mergedInto.reference} while this ticket is merged.
                  </p>
                ) : (
                  <ManageForm
                    {...ref}
                    status={ticket.status}
                    resolutionType={ticket.resolution_type}
                    priority={ticket.priority}
                    assigneeId={ticket.assignee_id}
                    projectId={ticket.project_id}
                    category={ticket.category}
                    staffList={staffList ?? []}
                    systems={systems ?? []}
                  />
                )}
              </CardContent>
            </Card>
          )}

          {staff && !merged && (
            <Card>
              <CardContent className="flex flex-col gap-4">
                <SectionHeading>Duplicate?</SectionHeading>
                <MergeForm {...ref} candidates={mergeCandidates ?? []} />
              </CardContent>
            </Card>
          )}

          {staff && duplicates && duplicates.length > 0 && (
            <Card>
              <CardContent className="flex flex-col gap-3">
                <SectionHeading className="flex items-center gap-2">
                  Merged duplicates <Badge variant="secondary">{duplicates.length}</Badge>
                </SectionHeading>
                {duplicates.map((duplicate) => (
                  <div key={duplicate.reference} className="min-w-0">
                    <Link href={`/tickets/${duplicate.reference}`} className="font-mono text-sm hover:underline">
                      {duplicate.reference}
                    </Link>
                    <p className="truncate text-sm text-muted-foreground">
                      {duplicate.title} · {duplicate.reporter?.name}
                    </p>
                  </div>
                ))}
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
                {ticket.resolution_type && <DetailRow label="Fix type">{RESOLUTION_LABELS[ticket.resolution_type]}</DetailRow>}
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
function TimelineItem({ indicator, compact = false, seen, children }: { indicator: ReactNode; compact?: boolean; seen?: string; children: ReactNode }) {
  return (
    // data-seen: SeenTracker watches this entry until it has been on screen long enough.
    <li data-seen={seen} className="relative flex gap-3 pb-6 last:pb-0">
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

/** Admins: who has had this entry on screen, first time, with the ticket status then. */
function SeenBy({ views }: { views: EntryView[] }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="xs"
          className="h-5 px-1.5 text-muted-foreground"
          aria-label={`Seen by ${views.length} ${views.length === 1 ? "person" : "people"}`}
        >
          <Eye data-icon="inline-start" />
          {views.length}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-72 flex-col gap-3">
        <div>
          <p className="text-sm font-medium">Seen by</p>
          <p className="text-sm text-muted-foreground">First time on screen, with the ticket status then.</p>
        </div>
        {views.length ? (
          views.map((view) => (
            <div key={view.user_id} className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{view.viewer?.name ?? "Unknown"}</p>
                <p className="text-sm text-muted-foreground">{formatDateTime(view.seen_at)}</p>
              </div>
              <StatusBadge status={view.ticket_status} />
            </div>
          ))
        ) : (
          <p className="text-sm text-muted-foreground">Nobody else has seen this yet.</p>
        )}
      </PopoverContent>
    </Popover>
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
