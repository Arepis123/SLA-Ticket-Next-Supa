import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TriangleAlert } from "lucide-react";
import { Callout, PageHeader } from "@/components/app-ui";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { reportBugTour, SAMPLE_BUG_REPORT, shouldShowTour } from "@/lib/tours";
import { TicketForm } from "./ticket-form";

export const metadata: Metadata = { title: "Report a bug" };

export default async function NewTicketPage({ searchParams }: PageProps<"/tickets/new">) {
  const { tour } = await searchParams;
  const user = await getCurrentUser();

  // Only clients report bugs; staff work on them.
  if (user.role !== "client") {
    notFound();
  }

  // RLS already limits this to the client's own company; the filters drop
  // systems (or a whole company) that were deactivated.
  const supabase = await createClient();
  const { data: targets } = await supabase.from("sla_policies").select("priority, response_minutes, resolution_minutes");
  const { data: systems } = await supabase
    .from("projects")
    .select("id, name, company:companies!inner(is_active)")
    .eq("is_active", true)
    .eq("company.is_active", true)
    .order("name");

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader
        breadcrumbs={[{ label: user.isClientAdmin ? "Company Tickets" : "My Tickets", href: "/tickets" }, { label: "New" }]}
        title="Report a bug"
        description="Tell us what went wrong. The more detail you give, the faster we can fix it."
      />
      {systems?.length ? (
        <TicketForm
          systems={systems}
          targets={targets ?? []}
          {...((await shouldShowTour("report-bug", tour)) && { tour: reportBugTour(), sample: SAMPLE_BUG_REPORT })}
        />
      ) : (
        <Callout color="amber" icon={TriangleAlert} title="No systems available">
          There are no active systems linked to your account yet. Please contact the administrator.
        </Callout>
      )}
    </div>
  );
}
