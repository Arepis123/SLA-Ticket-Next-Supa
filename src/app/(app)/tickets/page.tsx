import type { Metadata } from "next";
import Link from "next/link";
import { Bug, Inbox, X } from "lucide-react";
import { EmptyRow, PageHeader, Pagination, TableCard, UserAvatar } from "@/components/app-ui";
import { FilterForm } from "@/components/filter-form";
import { SearchInput } from "@/components/search-input";
import { PriorityBadge, SlaBadge, StatusBadge } from "@/components/ticket-badges";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { searchPattern } from "@/lib/forms";
import { PAGE_SIZE, pageFrom, param } from "@/lib/params";
import { isSlaState, SLA_LABELS, slaHint } from "@/lib/sla";
import { createClient } from "@/lib/supabase/server";
import { startOfDay, startOfNextDay, validDate, type ViewFilters } from "@/lib/ticket-filters";
import {
  formatDateTime,
  PRIORITIES,
  STATUS_LABELS,
  timeAgo,
  UNRESOLVED_STATUSES,
  type TicketPriority,
  type TicketStatus,
} from "@/lib/tickets";
import { GuidedTour } from "@/components/guided-tour";
import { shouldShowTour, ticketsTour } from "@/lib/tours";
import { SavedViews, type SavedView } from "./saved-views";

export const metadata: Metadata = { title: "Tickets" };

const SORTS = {
  newest: { column: "created_at", ascending: false, label: "Newest first" },
  oldest: { column: "created_at", ascending: true, label: "Oldest first" },
  updated: { column: "updated_at", ascending: false, label: "Recently updated" },
  priority: { column: "priority", ascending: true, label: "Most severe first" },
  due: { column: "resolution_due_at", ascending: true, label: "Deadline soonest" },
} as const;

type Sort = keyof typeof SORTS;

export default async function TicketsPage({ searchParams }: PageProps<"/tickets">) {
  const params = await searchParams;
  const user = await getCurrentUser();
  const staff = isStaff(user);

  // Read every filter from the URL, ignoring values that are not allowed.
  const q = param(params.q);
  const status = param(params.status);
  const priority = PRIORITIES.find((option) => option.value === param(params.priority))?.value;
  const system = param(params.system);
  // Only staff work across clients; RLS keeps clients to their own anyway.
  const company = staff ? param(params.company) : "";
  const sla = param(params.sla);
  const assignee = staff ? param(params.assignee) : "";
  // Submitted between these dates (inclusive), in the app's timezone.
  const from = validDate(param(params.from));
  const to = validDate(param(params.to));
  const sort: Sort = param(params.sort) in SORTS ? (param(params.sort) as Sort) : "newest";
  const page = pageFrom(params.page);

  const supabase = await createClient();

  // reporter and assignee both point at profiles, so the foreign key name says
  // which one each embed follows.
  let query = supabase
    .from("tickets")
    .select(
      `reference, title, status, priority, created_at, updated_at, response_due_at, resolution_due_at, first_responded_at, paused_at, resolved_at, sla_state,
       project:projects(name),
       company:companies(name),
       reporter:profiles!tickets_reporter_id_fkey(name),
       assignee:profiles!tickets_assignee_id_fkey(name)`,
      { count: "exact" },
    )
    .order(SORTS[sort].column, { ascending: SORTS[sort].ascending })
    .order("id", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  // No "only my tickets" filter anywhere: Row Level Security already decides
  // which tickets this user may see.
  if (q) {
    const pattern = searchPattern(q);
    query = query.or(`title.ilike.${pattern},reference.ilike.${pattern}`);
  }
  if (status === "unresolved") {
    query = query.in("status", UNRESOLVED_STATUSES);
  } else if (status in STATUS_LABELS) {
    query = query.eq("status", status as TicketStatus);
  }
  if (priority) {
    query = query.eq("priority", priority as TicketPriority);
  }
  if (system) {
    query = query.eq("project_id", Number(system));
  }
  if (company) {
    query = query.eq("company_id", Number(company));
  }
  if (from) {
    query = query.gte("created_at", startOfDay(from));
  }
  if (to) {
    query = query.lt("created_at", startOfNextDay(to));
  }
  // sla_state is a computed field (a database function), yet it filters like a column.
  if (isSlaState(sla)) {
    query = query.eq("sla_state", sla);
  }
  if (assignee === "me") {
    query = query.eq("assignee_id", user.id);
  } else if (assignee === "unassigned") {
    query = query.is("assignee_id", null);
  }

  let systemsQuery = supabase.from("projects").select("id, name, company:companies(name)").order("name");
  if (company) {
    systemsQuery = systemsQuery.eq("company_id", Number(company));
  }

  const [{ data: tickets, count }, { data: systems }, { data: companies }, { data: savedViews }] = await Promise.all([
    query,
    systemsQuery,
    staff ? supabase.from("companies").select("id, name").order("name") : Promise.resolve({ data: [] }),
    // RLS returns only this user's own views.
    supabase.from("saved_views").select("id, name, filters").order("name"),
  ]);

  const showTour = await shouldShowTour("tickets", params.tour);
  const filtered = Boolean(q || status || priority || system || company || assignee || sla || from || to);
  const current: ViewFilters = { q, status, priority: priority ?? "", company, system, sla, assignee, from, to, sort: sort === "newest" ? "" : sort };

  // The current filters in words, for the save-view form.
  const summary = [
    q && `Search “${q}”`,
    status === "unresolved" ? "All unresolved" : STATUS_LABELS[status as TicketStatus],
    priority && PRIORITIES.find((option) => option.value === priority)?.label,
    company && companies?.find((option) => String(option.id) === company)?.name,
    system && systems?.find((option) => String(option.id) === system)?.name,
    isSlaState(sla) && `SLA ${SLA_LABELS[sla].toLowerCase()}`,
    assignee === "me" ? "Assigned to me" : assignee === "unassigned" ? "Unassigned" : "",
    (from || to) && `Submitted ${from ? `from ${from}` : ""}${from && to ? " " : ""}${to ? `to ${to}` : ""}`,
    sort !== "newest" && SORTS[sort].label,
  ].filter((part): part is string => Boolean(part));
  const total = count ?? 0;
  const columns = staff ? 7 : 6;

  return (
    <>
      <PageHeader
        title={user.isClientAdmin ? "Company Tickets" : user.role === "client" ? "My Tickets" : "Tickets"}
        description={`${total} ${total === 1 ? "ticket" : "tickets"}`}
        actions={
          user.role === "client" && (
            <Button asChild data-tour="report-bug">
              <Link href="/tickets/new">
                <Bug data-icon="inline-start" /> Report a bug
              </Link>
            </Button>
          )
        }
      />

      {showTour && <GuidedTour tour="tickets" steps={ticketsTour(user)} />}

      <SavedViews views={(savedViews ?? []) as SavedView[]} current={current} summary={summary} />

      <FilterForm data-tour="ticket-filters" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
        <SearchInput name="q" placeholder="Search ref or title…" defaultValue={q} aria-label="Search tickets" className="xl:col-span-2" />
        <NativeSelect name="status" defaultValue={status} aria-label="Status" className="w-full">
          <NativeSelectOption value="">All statuses</NativeSelectOption>
          <NativeSelectOption value="unresolved">All unresolved</NativeSelectOption>
          {Object.entries(STATUS_LABELS).map(([value, label]) => (
            <NativeSelectOption key={value} value={value}>
              {label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect name="priority" defaultValue={priority ?? ""} aria-label="Priority" className="w-full">
          <NativeSelectOption value="">All priorities</NativeSelectOption>
          {PRIORITIES.map((option) => (
            <NativeSelectOption key={option.value} value={option.value}>
              {option.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        {staff && (
          <NativeSelect name="company" defaultValue={company} aria-label="Client" className="w-full">
            <NativeSelectOption value="">All clients</NativeSelectOption>
            {companies?.map((option) => (
              <NativeSelectOption key={option.id} value={option.id}>
                {option.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        <NativeSelect name="system" defaultValue={system} aria-label="System" className="w-full">
          <NativeSelectOption value="">All systems</NativeSelectOption>
          {systems?.map((option) => (
            <NativeSelectOption key={option.id} value={option.id}>
              {staff && !company ? `${option.name} — ${option.company?.name}` : option.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect name="sla" defaultValue={sla} aria-label="SLA" className="w-full">
          <NativeSelectOption value="">Any SLA state</NativeSelectOption>
          {Object.entries(SLA_LABELS).map(([value, label]) => (
            <NativeSelectOption key={value} value={value}>
              {label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        {staff && (
          <NativeSelect name="assignee" defaultValue={assignee} aria-label="Assignee" className="w-full">
            <NativeSelectOption value="">Anyone</NativeSelectOption>
            <NativeSelectOption value="me">Assigned to me</NativeSelectOption>
            <NativeSelectOption value="unassigned">Unassigned</NativeSelectOption>
          </NativeSelect>
        )}
        <NativeSelect name="sort" defaultValue={sort} aria-label="Sort" className="w-full">
          {Object.entries(SORTS).map(([value, option]) => (
            <NativeSelectOption key={value} value={value}>
              {option.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <label className="flex items-center gap-2 text-sm text-muted-foreground xl:col-span-2">
          <span className="shrink-0">Submitted from</span>
          <Input type="date" name="from" defaultValue={from} max={to || undefined} aria-label="Submitted from" className="min-w-0" />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted-foreground xl:col-span-2">
          <span className="shrink-0">to</span>
          <Input type="date" name="to" defaultValue={to} min={from || undefined} aria-label="Submitted to" className="min-w-0" />
        </label>
        <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-4 xl:col-span-8">
          <Button type="submit" variant="outline" size="sm">
            Apply
          </Button>
          {filtered && (
            <Button variant="ghost" size="sm" asChild>
              <Link href="/tickets">
                <X data-icon="inline-start" /> Clear filters
              </Link>
            </Button>
          )}
        </div>
      </FilterForm>

      <div data-tour="ticket-list">
      <TableCard
        footer={
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            params={{ q, status, priority, company, system, sla, assignee, from, to, sort: sort === "newest" ? undefined : sort }}
          />
        }
      >
        <TableHeader>
          <TableRow>
            <TableHead>Ref</TableHead>
            <TableHead>Issue</TableHead>
            <TableHead>Priority</TableHead>
            <TableHead>Status</TableHead>
            {staff && <TableHead>Assignee</TableHead>}
            <TableHead>SLA</TableHead>
            <TableHead>Opened</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {tickets?.map((ticket, index) => (
            <TableRow key={ticket.reference} data-tour={index === 0 ? "ticket-row" : undefined}>
              <TableCell className="font-mono text-xs">
                <Link href={`/tickets/${ticket.reference}`} className="text-muted-foreground hover:text-foreground hover:underline">
                  {ticket.reference}
                </Link>
              </TableCell>
              <TableCell className="max-w-96">
                <Link href={`/tickets/${ticket.reference}`} className="block truncate font-medium hover:underline">
                  {ticket.title}
                </Link>
                <div className="truncate text-muted-foreground">
                  {ticket.project?.name}
                  {staff && ` · ${ticket.company?.name}`}
                  {(staff || user.isClientAdmin) && ` · ${ticket.reporter?.name}`}
                </div>
              </TableCell>
              <TableCell>
                <PriorityBadge priority={ticket.priority} />
              </TableCell>
              <TableCell>
                <StatusBadge status={ticket.status} />
              </TableCell>
              {staff && (
                <TableCell>
                  {ticket.assignee ? (
                    <div className="flex items-center gap-2">
                      <UserAvatar name={ticket.assignee.name} size="sm" />
                      {ticket.assignee.name}
                    </div>
                  ) : (
                    <span className="text-muted-foreground italic">Unassigned</span>
                  )}
                </TableCell>
              )}
              <TableCell>
                <SlaBadge state={ticket.sla_state} />
                <div className="mt-1 text-muted-foreground">{slaHint(ticket)}</div>
              </TableCell>
              <TableCell title={formatDateTime(ticket.created_at)}>{timeAgo(ticket.created_at)}</TableCell>
            </TableRow>
          ))}
          {!tickets?.length && (
            <EmptyRow colSpan={columns} icon={Inbox}>
              {filtered ? "No tickets match your filters." : "No tickets yet."}
            </EmptyRow>
          )}
        </TableBody>
      </TableCard>
      </div>
    </>
  );
}
