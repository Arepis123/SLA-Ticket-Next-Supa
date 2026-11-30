import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Trash2 } from "lucide-react";
import { DangerZone, PageHeader } from "@/components/app-ui";
import { ConfirmButton } from "@/components/submit-button";
import { createClient } from "@/lib/supabase/server";
import { deleteSystem } from "../actions";
import { SystemForm } from "../system-form";

export const metadata: Metadata = { title: "Edit system" };

export default async function EditSystemPage({ params }: PageProps<"/admin/systems/[id]">) {
  const { id } = await params;

  const supabase = await createClient();
  const [{ data: system }, { data: companies }] = await Promise.all([
    supabase.from("projects").select("*").eq("id", Number(id)).maybeSingle(),
    supabase.from("companies").select("id, name").order("name"),
  ]);

  if (!system) {
    notFound();
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <PageHeader breadcrumbs={[{ label: "Systems", href: "/admin/systems" }, { label: system.name }]} title="Edit system" />

      <SystemForm system={system} companies={companies ?? []} />

      <DangerZone title="Delete system" description="To keep it in old reports but stop new tickets, switch Active off instead.">
        <form action={deleteSystem.bind(null, system.id)}>
          <ConfirmButton title={`Delete ${system.name}?`} message="This cannot be undone." pendingText="Deleting…">
            <Trash2 data-icon="inline-start" /> Delete system
          </ConfirmButton>
        </form>
      </DangerZone>
    </div>
  );
}
