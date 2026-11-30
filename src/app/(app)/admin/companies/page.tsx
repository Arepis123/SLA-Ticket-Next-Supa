import type { Metadata } from "next";
import Link from "next/link";
import { Ellipsis, LayoutGrid, Plus, SquarePen, Users } from "lucide-react";
import { ColorBadge, EmptyRow, Notice, PageHeader, Pagination, TableCard } from "@/components/app-ui";
import { SearchInput } from "@/components/search-input";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { searchPattern } from "@/lib/forms";
import { PAGE_SIZE, pageFrom, param } from "@/lib/params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Clients" };

const SAVED: Record<string, string> = {
  created: "Client created.",
  updated: "Client updated.",
  deleted: "Client deleted.",
};

export default async function CompaniesPage({ searchParams }: PageProps<"/admin/companies">) {
  const params = await searchParams;
  const q = param(params.q);
  const page = pageFrom(params.page);
  const saved = SAVED[param(params.saved)];

  const supabase = await createClient();

  // projects(count) and profiles(count) are related-row counts, like
  // Laravel's withCount(). count: "exact" also returns the total for paging.
  let query = supabase
    .from("companies")
    .select("id, name, contact_person, email, phone, is_active, projects(count), profiles(count)", { count: "exact" })
    .order("name")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (q) {
    query = query.ilike("name", searchPattern(q));
  }

  const { data: companies, count } = await query;

  return (
    <>
      <PageHeader
        title="Clients"
        description="Companies you build and support systems for."
        actions={
          <Button asChild>
            <Link href="/admin/companies/new">
              <Plus data-icon="inline-start" /> Add client
            </Link>
          </Button>
        }
      />

      {saved && <Notice>{saved}</Notice>}

      {/* A plain GET form: submitting it just changes the URL to ?q=..., no JavaScript needed. */}
      <form className="max-w-sm">
        <SearchInput name="q" placeholder="Search clients…" defaultValue={q} aria-label="Search clients" />
      </form>

      <TableCard footer={<Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} params={{ q }} />}>
        <TableHeader>
          <TableRow>
            <TableHead>Client</TableHead>
            <TableHead>Contact</TableHead>
            <TableHead className="text-center">Systems</TableHead>
            <TableHead className="text-center">Users</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {companies?.map((company) => (
            <TableRow key={company.id}>
              <TableCell className="font-medium">
                <Link href={`/admin/companies/${company.id}`} className="hover:underline">
                  {company.name}
                </Link>
              </TableCell>
              <TableCell>
                <div className="font-medium">{company.contact_person || "—"}</div>
                <div className="text-muted-foreground">{[company.email, company.phone].filter(Boolean).join(" · ")}</div>
              </TableCell>
              <TableCell className="text-center tabular-nums">
                <Link href={`/admin/systems?company=${company.id}`} className="hover:underline">
                  {company.projects[0]?.count ?? 0}
                </Link>
              </TableCell>
              <TableCell className="text-center tabular-nums">
                <Link href={`/admin/users?company=${company.id}`} className="hover:underline">
                  {company.profiles[0]?.count ?? 0}
                </Link>
              </TableCell>
              <TableCell>
                <ColorBadge color={company.is_active ? "green" : "zinc"}>{company.is_active ? "Active" : "Inactive"}</ColorBadge>
              </TableCell>
              <TableCell className="w-12 text-right">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${company.name}`}>
                      <Ellipsis />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                      <Link href={`/admin/companies/${company.id}`}>
                        <SquarePen /> Edit
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href={`/admin/systems?company=${company.id}`}>
                        <LayoutGrid /> Systems
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href={`/admin/users?company=${company.id}`}>
                        <Users /> Users
                      </Link>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          ))}
          {!companies?.length && <EmptyRow colSpan={6}>{q ? "No clients match your search." : "No clients yet."}</EmptyRow>}
        </TableBody>
      </TableCard>
    </>
  );
}
