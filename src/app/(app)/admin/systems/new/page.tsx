import type { Metadata } from "next";
import { PageHeader } from "@/components/app-ui";
import { param } from "@/lib/params";
import { createClient } from "@/lib/supabase/server";
import { SystemForm } from "../system-form";

export const metadata: Metadata = { title: "New system" };

export default async function NewSystemPage({ searchParams }: PageProps<"/admin/systems/new">) {
  const { company } = await searchParams;

  const supabase = await createClient();
  const { data: companies } = await supabase.from("companies").select("id, name").eq("is_active", true).order("name");

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <PageHeader breadcrumbs={[{ label: "Systems", href: "/admin/systems" }, { label: "New" }]} title="New system" />
      <SystemForm companies={companies ?? []} defaultCompanyId={param(company)} />
    </div>
  );
}
