import type { Metadata } from "next";
import Link from "next/link";
import { Ban, CircleCheck, Ellipsis, SquarePen, UserPlus } from "lucide-react";
import { ColorBadge, EmptyRow, Notice, PageHeader, Pagination, TableCard, UserAvatar } from "@/components/app-ui";
import { FilterForm } from "@/components/filter-form";
import { SearchInput } from "@/components/search-input";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getCurrentUser, ROLE_LABELS, type UserRole } from "@/lib/auth";
import type { Color } from "@/lib/colors";
import { searchPattern } from "@/lib/forms";
import { PAGE_SIZE, pageFrom, param } from "@/lib/params";
import { createClient } from "@/lib/supabase/server";
import { setUserActive } from "./actions";

export const metadata: Metadata = { title: "Users" };

const SAVED: Record<string, string> = {
  created: "User created.",
  "created-link-sent": "User created. A link to set their password has been emailed to them.",
  "created-link-failed": "User created, but the email could not be sent. Open their page and send the link again.",
  updated: "User updated.",
  activated: "User activated.",
  deactivated: "User deactivated. They can no longer log in.",
};

const ROLES = Object.keys(ROLE_LABELS) as UserRole[];

/** Same as UserRole::color() in the Laravel app. */
const ROLE_COLORS: Record<UserRole, Color> = { admin: "purple", internal: "blue", client: "zinc" };

export default async function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  const params = await searchParams;
  const q = param(params.q);
  const role = ROLES.find((option) => option === param(params.role));
  const company = param(params.company);
  const page = pageFrom(params.page);
  const saved = SAVED[param(params.saved)];

  const currentUser = await getCurrentUser();
  const supabase = await createClient();

  // Reading profiles needs no secret key: the "Staff see every profile"
  // policy already lets an admin see everyone.
  let query = supabase
    .from("profiles")
    .select("id, name, email, role, is_client_admin, is_active, company:companies(name)", { count: "exact" })
    .order("name")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (q) {
    const pattern = searchPattern(q);
    query = query.or(`name.ilike.${pattern},email.ilike.${pattern}`);
  }
  if (role) {
    query = query.eq("role", role);
  }
  if (company) {
    query = query.eq("company_id", Number(company));
  }

  const [{ data: users, count }, { data: companies }] = await Promise.all([
    query,
    supabase.from("companies").select("id, name").order("name"),
  ]);

  return (
    <>
      <PageHeader
        title="Users"
        description="Client accounts submit tickets and see their own; a client admin sees every ticket of their company. Internal accounts work on them. Only admins can manage settings."
        actions={
          <Button asChild>
            <Link href={company ? `/admin/users/new?company=${company}` : "/admin/users/new"}>
              <UserPlus data-icon="inline-start" /> Add user
            </Link>
          </Button>
        }
      />

      {saved && <Notice>{saved}</Notice>}

      <FilterForm className="flex flex-wrap gap-3">
        <SearchInput name="q" placeholder="Search name or email…" defaultValue={q} aria-label="Search users" className="max-w-sm" />
        <NativeSelect name="role" defaultValue={role ?? ""} aria-label="Filter by role" className="w-44">
          <NativeSelectOption value="">All roles</NativeSelectOption>
          {ROLES.map((option) => (
            <NativeSelectOption key={option} value={option}>
              {ROLE_LABELS[option]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect name="company" defaultValue={company} aria-label="Filter by client" className="w-full max-w-xs">
          <NativeSelectOption value="">All clients</NativeSelectOption>
          {companies?.map((option) => (
            <NativeSelectOption key={option.id} value={option.id}>
              {option.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FilterForm>

      <TableCard footer={<Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} params={{ q, role, company }} />}>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Client</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users?.map((user) => (
            <TableRow key={user.id}>
              <TableCell>
                <div className="flex items-center gap-3">
                  <UserAvatar name={user.name} />
                  <div>
                    <Link href={`/admin/users/${user.id}`} className="font-medium hover:underline">
                      {user.name}
                    </Link>
                    <div className="text-muted-foreground">{user.email}</div>
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <ColorBadge color={user.is_client_admin ? "teal" : ROLE_COLORS[user.role]}>
                  {user.is_client_admin ? "Client admin" : ROLE_LABELS[user.role]}
                </ColorBadge>
              </TableCell>
              <TableCell>{user.company?.name ?? "—"}</TableCell>
              <TableCell>
                <ColorBadge color={user.is_active ? "green" : "zinc"}>{user.is_active ? "Active" : "Inactive"}</ColorBadge>
              </TableCell>
              <TableCell className="w-12 text-right">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${user.name}`}>
                      <Ellipsis />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                      <Link href={`/admin/users/${user.id}`}>
                        <SquarePen /> Edit
                      </Link>
                    </DropdownMenuItem>
                    {user.id !== currentUser.id && (
                      <>
                        <DropdownMenuSeparator />
                        <form action={setUserActive.bind(null, user.id, !user.is_active)}>
                          <DropdownMenuItem variant={user.is_active ? "destructive" : "default"} asChild>
                            <button type="submit" className="w-full">
                              {user.is_active ? <Ban /> : <CircleCheck />}
                              {user.is_active ? "Deactivate" : "Activate"}
                            </button>
                          </DropdownMenuItem>
                        </form>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          ))}
          {!users?.length && <EmptyRow colSpan={5}>No users found.</EmptyRow>}
        </TableBody>
      </TableCard>
    </>
  );
}
