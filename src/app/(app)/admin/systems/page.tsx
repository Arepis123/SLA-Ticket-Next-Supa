import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, Plus } from "lucide-react";
import { ColorBadge, EmptyRow, Notice, PageHeader, Pagination, TableCard } from "@/components/app-ui";
import { FilterForm } from "@/components/filter-form";
import { SearchInput } from "@/components/search-input";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { searchPattern } from "@/lib/forms";
import { PAGE_SIZE, pageFrom, param } from "@/lib/params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Systems" };

const SAVED: Record<string, string> = {
  created: "System created.",
  updated: "System updated.",
  deleted: "System deleted.",
};

export default async function SystemsPage({ searchParams }: PageProps<"/admin/systems">) {
  const params = await searchParams;
  const q = param(params.q);
  const company = param(params.company);
  const page = pageFrom(params.page);
  const saved = SAVED[param(params.saved)];

  const supabase = await createClient();

  let query = supabase
    .from("projects")
    .select("id, name, code, url, is_active, company:companies(id, name)", { count: "exact" })
    .order("name")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (q) {
    const pattern = searchPattern(q);
    query = query.or(`name.ilike.${pattern},code.ilike.${pattern}`);
  }
  if (company) {
    query = query.eq("company_id", Number(company));
  }

  // Two independent queries, run at the same time instead of one after the other.
  const [{ data: systems, count }, { data: companies }] = await Promise.all([
    query,
    supabase.from("companies").select("id, name").order("name"),
  ]);

  return (
    <>
      <PageHeader
        title="Systems"
        description="The applications each client can report bugs against."
        actions={
          <Button asChild>
            <Link href={company ? `/admin/systems/new?company=${company}` : "/admin/systems/new"}>
              <Plus data-icon="inline-start" /> Add system
            </Link>
          </Button>
        }
      />

      {saved && <Notice>{saved}</Notice>}

      <FilterForm className="flex flex-wrap gap-3">
        <SearchInput name="q" placeholder="Search name or code…" defaultValue={q} aria-label="Search systems" className="max-w-sm" />
        <NativeSelect name="company" defaultValue={company} aria-label="Filter by client" className="w-full max-w-xs">
          <NativeSelectOption value="">All clients</NativeSelectOption>
          {companies?.map((option) => (
            <NativeSelectOption key={option.id} value={option.id}>
              {option.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FilterForm>

      <TableCard footer={<Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} params={{ q, company }} />}>
        <TableHeader>
          <TableRow>
            <TableHead>System</TableHead>
            <TableHead>Client</TableHead>
            <TableHead>URL</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {systems?.map((system) => (
            <TableRow key={system.id}>
              <TableCell>
                <Link href={`/admin/systems/${system.id}`} className="font-medium hover:underline">
                  {system.name}
                </Link>
                {system.code && <span className="ml-2 font-mono text-xs text-muted-foreground">{system.code}</span>}
              </TableCell>
              <TableCell>{system.company?.name}</TableCell>
              <TableCell className="max-w-56 truncate">
                {system.url ? (
                  <a href={system.url} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground">
                    {system.url.replace(/^https?:\/\//, "")} <ExternalLink className="size-3" />
                  </a>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell>
                <ColorBadge color={system.is_active ? "green" : "zinc"}>{system.is_active ? "Active" : "Inactive"}</ColorBadge>
              </TableCell>
            </TableRow>
          ))}
          {!systems?.length && <EmptyRow colSpan={4}>{q || company ? "No systems match these filters." : "No systems yet."}</EmptyRow>}
        </TableBody>
      </TableCard>
    </>
  );
}
