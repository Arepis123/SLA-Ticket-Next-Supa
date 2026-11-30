import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Trash2 } from "lucide-react";
import { DangerZone, Notice, PageHeader } from "@/components/app-ui";
import { ConfirmButton } from "@/components/submit-button";
import { createClient } from "@/lib/supabase/server";
import { deleteCompany } from "../actions";
import { CompanyForm } from "../company-form";

export const metadata: Metadata = { title: "Edit client" };

/**
 * [id] in the folder name is a dynamic segment, like {company} in a Laravel
 * route: /admin/companies/3 renders this page with params.id = "3".
 */
export default async function EditCompanyPage({ params, searchParams }: PageProps<"/admin/companies/[id]">) {
  const { id } = await params;
  const { error } = await searchParams;

  const supabase = await createClient();
  const { data: company } = await supabase.from("companies").select("*").eq("id", Number(id)).maybeSingle();

  if (!company) {
    notFound();
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <PageHeader breadcrumbs={[{ label: "Clients", href: "/admin/companies" }, { label: company.name }]} title="Edit client" />

      {error === "in-use" && <Notice tone="error">This client still has users. Deactivate it instead, or move its users first.</Notice>}

      <CompanyForm company={company} />

      <DangerZone title="Delete client" description="Also deletes its systems. Only possible while it has no users.">
        <form action={deleteCompany.bind(null, company.id)}>
          <ConfirmButton title={`Delete ${company.name}?`} message="Its systems are deleted too. This cannot be undone." pendingText="Deleting…">
            <Trash2 data-icon="inline-start" /> Delete client
          </ConfirmButton>
        </form>
      </DangerZone>
    </div>
  );
}
