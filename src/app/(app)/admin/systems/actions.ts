"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { checkbox, formValues, invalid, optionalText, requiredText, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

const systemSchema = z.object({
  company_id: z.coerce.number({ error: "Choose a client." }).int().positive("Choose a client."),
  name: requiredText(255, "name"),
  code: optionalText(20),
  url: optionalText(255).pipe(z.url("Enter a full URL, starting with https://").nullable()),
  description: optionalText(2000),
  is_active: checkbox,
});

/** Creates a system (id = null) or updates one; stored in the projects table. */
export async function saveSystem(id: number | null, _previous: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const values = formValues(formData);
  const parsed = systemSchema.safeParse(values);

  if (!parsed.success) {
    return invalid(parsed.error, values);
  }

  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("projects").update(parsed.data).eq("id", id)
    : await supabase.from("projects").insert(parsed.data);

  if (error) {
    // 23503 = foreign key violation: the chosen client does not exist.
    const message = error.code === "23503" ? "That client no longer exists." : `Could not save: ${error.message}`;
    return { errors: {}, values, message };
  }

  redirect(`/admin/systems?saved=${id ? "updated" : "created"}`);
}

export async function deleteSystem(id: number) {
  await requireAdmin();

  // From step 3 on, a system with tickets will be deactivated instead.
  const supabase = await createClient();
  await supabase.from("projects").delete().eq("id", id);

  redirect("/admin/systems?saved=deleted");
}
