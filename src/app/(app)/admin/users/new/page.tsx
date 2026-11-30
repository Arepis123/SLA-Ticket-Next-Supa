import type { Metadata } from "next";
import { PageHeader } from "@/components/app-ui";
import { param } from "@/lib/params";
import { createClient } from "@/lib/supabase/server";
import { UserForm } from "../user-form";

export const metadata: Metadata = { title: "New user" };

export default async function NewUserPage({ searchParams }: PageProps<"/admin/users/new">) {
  const { company } = await searchParams;

  const supabase = await createClient();
  const { data: companies } = await supabase.from("companies").select("id, name").eq("is_active", true).order("name");

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <PageHeader
        breadcrumbs={[{ label: "Users", href: "/admin/users" }, { label: "New" }]}
        title="New user"
        description="Creates a login they can use straight away."
      />
      <UserForm companies={companies ?? []} defaultCompanyId={param(company)} />
    </div>
  );
}
