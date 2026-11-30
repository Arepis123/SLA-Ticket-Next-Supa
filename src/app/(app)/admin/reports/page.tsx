import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  ChevronDown,
  CircleCheck,
  CircleX,
  Download,
  FileText,
  Inbox,
  MessageCircleMore,
  ShieldCheck,
  Sheet,
  Wrench,
  Zap,
} from "lucide-react";
import { EmptyRow, PageHeader, SectionHeading, StatCard, TableCard } from "@/components/app-ui";
import { FilterForm } from "@/components/filter-form";
import { TrendChart } from "@/components/trend-chart";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { param } from "@/lib/params";
import {
  addDays,
  breakdowns,
  filterQuery,
  filtersFrom,
  formatDay,
  loadReportTickets,
  summary,
  todayInMalaysia,
  trend,
  type ReportFilters,
} from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Reports" };

/** Quick ranges, like the Flux date picker's presets. */
function presets(): { label: string; start: string; end: string }[] {
  const today = todayInMalaysia();
  const [year, month] = today.split("-").map(Number);
  const firstOfMonth = `${today.slice(0, 7)}-01`;
  const firstOfLastMonth = new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 10);

  return [
    { label: "Last 7 days", start: addDays(today, -6), end: today },
    { label: "Last 30 days", start: addDays(today, -29), end: today },
    { label: "Last 3 months", start: addDays(today, -89), end: today },
    { label: "This month", start: firstOfMonth, end: today },
    { label: "Last month", start: firstOfLastMonth, end: addDays(firstOfMonth, -1) },
    { label: "Year to date", start: `${year}-01-01`, end: today },
    { label: "Last year", start: `${year - 1}-01-01`, end: `${year - 1}-12-31` },
  ];
}

const percent = (value: number | null) => (value === null ? "—" : `${value}%`);

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  const params = await searchParams;
  const supabase = await createClient();

  const [{ data: companies }, { data: systems }] = await Promise.all([
    supabase.from("companies").select("id, name").order("name"),
    supabase.from("projects").select("id, name, company_id, company:companies(name)").order("name"),
  ]);

  const filters = filtersFrom(params);
  // With a client chosen, only offer that client's systems, and drop a system
  // left over from another client (as the Laravel page resets it).
  const systemOptions = (systems ?? []).filter((system) => !filters.company || String(system.company_id) === filters.company);
  if (!systemOptions.some((system) => String(system.id) === filters.system)) {
    filters.system = "";
  }

  const tickets = await loadReportTickets(supabase, filters);
  const figures = summary(tickets);
  const groups = breakdowns(tickets);
  const tab = groups.find((group) => group.key === param(params.tab)) ?? groups[0];
  const query = filterQuery(filters);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Reports"
        description={`SLA performance for tickets opened ${formatDay(filters.start)} – ${formatDay(filters.end)}.`}
        actions={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" disabled={figures.opened === 0}>
                <Download data-icon="inline-start" /> Export <ChevronDown data-icon="inline-end" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {/* Plain links: the browser downloads what the route handlers send back. */}
              <DropdownMenuItem asChild>
                <a href={`/admin/reports/pdf?${query}`}>
                  <FileText /> PDF report
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href={`/admin/reports/csv?${query}`}>
                  <Sheet /> CSV (one row per ticket)
                </a>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />

      <Filters filters={filters} companies={companies ?? []} systems={systemOptions} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Tickets opened" value={figures.opened} hint={`${figures.open} still open`} icon={Inbox} color="sky" />
        <StatCard label="Resolved" value={figures.resolved} hint="Resolved or closed" icon={CircleCheck} color="green" />
        <StatCard label="SLA breached" value={figures.breached} hint="Missed a response or resolution target" icon={CircleX} color="red" />
        <StatCard label="Resolution SLA compliance" value={percent(figures.compliance)} hint="Of resolved tickets" icon={ShieldCheck} color="emerald" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="First-response SLA compliance" value={percent(figures.responseCompliance)} icon={Zap} color="indigo" />
        <StatCard label="Avg. first response" value={figures.avgResponse ?? "—"} icon={MessageCircleMore} color="amber" />
        <StatCard label="Avg. resolution time" value={figures.avgResolution ?? "—"} icon={Wrench} color="cyan" />
      </div>

      <Card>
        <CardContent>
          <SectionHeading>Tickets opened over the period</SectionHeading>
          <TrendChart data={trend(tickets, filters)} valueLabel="Tickets opened" />
        </CardContent>
      </Card>

      <section className="flex flex-col gap-4">
        <SectionHeading>Breakdown</SectionHeading>
        {/* Tabs as links, so the chosen breakdown is part of the URL. */}
        <nav className="flex gap-5 overflow-x-auto border-b" aria-label="Breakdown">
          {groups.map((group) => (
            <TabLink key={group.key} href={`?${query}&tab=${group.key}`} active={group.key === tab.key}>
              By {group.label.toLowerCase()}
            </TabLink>
          ))}
        </nav>

        <TableCard>
          <TableHeader>
            <TableRow>
              <TableHead>{tab.label}</TableHead>
              <TableHead className="text-center">Opened</TableHead>
              <TableHead className="text-center">Resolved</TableHead>
              <TableHead className="text-center">Still open</TableHead>
              <TableHead className="text-center">Breached</TableHead>
              <TableHead className="text-center">SLA compliance</TableHead>
              <TableHead className="text-center">Avg. resolution</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tab.rows.map((row) => (
              <TableRow key={row.key}>
                <TableCell className="max-w-80 truncate font-medium">{row.label}</TableCell>
                <TableCell className="text-center tabular-nums">{row.opened}</TableCell>
                <TableCell className="text-center tabular-nums">{row.resolved}</TableCell>
                <TableCell className="text-center tabular-nums">{row.open}</TableCell>
                <TableCell className={cn("text-center tabular-nums", row.breached > 0 && "font-medium text-red-600 dark:text-red-400")}>
                  {row.breached}
                </TableCell>
                <TableCell className="text-center tabular-nums">{percent(row.compliance)}</TableCell>
                <TableCell className="text-center tabular-nums">{row.avgResolution ?? "—"}</TableCell>
              </TableRow>
            ))}
            {tab.rows.length === 0 && (
              <EmptyRow colSpan={7} icon={Inbox}>
                No tickets were opened in this period.
              </EmptyRow>
            )}
          </TableBody>
        </TableCard>
      </section>
    </div>
  );
}

function Filters({
  filters,
  companies,
  systems,
}: {
  filters: ReportFilters;
  companies: { id: number; name: string }[];
  systems: { id: number; name: string; company: { name: string } | null }[];
}) {
  const scope = (start: string, end: string) => {
    const query = new URLSearchParams({ start, end });
    if (filters.company) query.set("company", filters.company);
    if (filters.system) query.set("system", filters.system);
    return `?${query.toString()}`;
  };

  return (
    <div className="flex flex-col gap-3">
      <FilterForm className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="text-muted-foreground">From</span>
          <Input type="date" name="start" defaultValue={filters.start} max={filters.end} className="w-40" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="text-muted-foreground">To</span>
          <Input type="date" name="end" defaultValue={filters.end} className="w-40" />
        </label>
        <NativeSelect name="company" defaultValue={filters.company} aria-label="Client" className="w-56">
          <NativeSelectOption value="">All clients</NativeSelectOption>
          {companies.map((company) => (
            <NativeSelectOption key={company.id} value={company.id}>
              {company.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect name="system" defaultValue={filters.system} aria-label="System" className="w-64">
          <NativeSelectOption value="">All systems</NativeSelectOption>
          {systems.map((system) => (
            <NativeSelectOption key={system.id} value={system.id}>
              {filters.company ? system.name : `${system.name} — ${system.company?.name}`}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Button type="submit" variant="outline">
          Apply
        </Button>
      </FilterForm>

      <div className="flex flex-wrap gap-1.5">
        {presets().map((preset) => {
          const active = preset.start === filters.start && preset.end === filters.end;
          return (
            <Button key={preset.label} variant={active ? "secondary" : "ghost"} size="sm" asChild>
              <Link href={scope(preset.start, preset.end)} aria-current={active ? "true" : undefined}>
                {preset.label}
              </Link>
            </Button>
          );
        })}
      </div>
    </div>
  );
}

function TabLink({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      scroll={false}
      className={cn(
        "-mb-px shrink-0 border-b-2 px-1 pb-2.5 text-sm font-medium whitespace-nowrap transition-colors",
        active ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </Link>
  );
}
