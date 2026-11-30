"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { checkFiles, filesFrom, storeFiles } from "@/lib/attachments";
import type { TablesInsert } from "@/lib/database.types";
import { formValues, invalid, optionalText, requiredText, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

const ticketSchema = z.object({
  project_id: z.coerce.number({ error: "Choose the system that has the problem." }).int().positive("Choose the system that has the problem."),
  title: requiredText(200, "summary"),
  category: z.enum(["bug", "error", "performance", "data_issue", "access", "other"]),
  environment: z.enum(["production", "staging", "development"]),
  priority: z.enum(["critical", "high", "medium", "low"], { error: "Choose how severe it is." }),
  description: requiredText(10000, "description"),
  steps_to_reproduce: optionalText(5000),
});

export async function createTicket(_previous: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();

  if (user.role !== "client") {
    return { errors: {}, values: {}, message: "Only clients report bugs." };
  }

  const values = formValues(formData);
  const parsed = ticketSchema.safeParse(values);

  if (!parsed.success) {
    return invalid(parsed.error, values);
  }

  // Checked before anything is saved, so a bad file never leaves a ticket behind.
  const files = await checkFiles(filesFrom(formData));

  if ("error" in files) {
    return { errors: { files: [files.error] }, values };
  }

  // Inserted as the logged-in client: the "Clients report tickets on their
  // own systems" policy checks the system belongs to their company, and the
  // trigger fills in the reference and company.
  // The generated types mark company_id and reference as required because the
  // columns are NOT NULL; they cannot see that the trigger fills them in.
  const row = parsed.data as TablesInsert<"tickets">;

  const supabase = await createClient();
  const { data: ticket, error } = await supabase.from("tickets").insert(row).select("id, reference").single();

  if (error) {
    // 42501 = blocked by a policy: most likely the system was deactivated
    // while the form was open.
    const message =
      error.code === "42501" ? "That system is not available for new tickets." : `Could not submit: ${error.message}`;
    return { errors: {}, values, message };
  }

  const failed = await storeFiles(supabase, { ticketId: ticket.id }, files.files);

  redirect(`/tickets/${ticket.reference}?submitted=1${failed ? `&files_failed=${failed}` : ""}`);
}
