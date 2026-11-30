import type { Metadata } from "next";
import { PageHeader } from "@/components/app-ui";
import { CompanyForm } from "../company-form";

export const metadata: Metadata = { title: "New client" };

export default function NewCompanyPage() {
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <PageHeader breadcrumbs={[{ label: "Clients", href: "/admin/companies" }, { label: "New" }]} title="New client" />
      <CompanyForm />
    </div>
  );
}
