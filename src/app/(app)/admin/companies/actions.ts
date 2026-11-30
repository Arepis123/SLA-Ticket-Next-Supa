"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { checkbox, formValues, invalid, optionalText, requiredText, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

// Like the rules array in Laravel's $this->validate().
const companySchema = z.object({
  name: requiredText(255, "name"),
  contact_person: optionalText(255),
  email: optionalText(255).pipe(z.email("Enter a valid email address.").nullable()),
  phone: optionalText(50),
  is_active: checkbox,
});

/**
 * Creates a company (id = null) or updates one. The form binds the id in:
 * saveCompany.bind(null, id).
 *
 * This uses the normal, logged-in Supabase client, not the secret key: the
 * "Admins manage companies" policy is what allows the write, so even a bug
 * here could not let a non-admin change companies.
 */
export async function saveCompany(id: number | null, _previous: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const values = formValues(formData);
  const parsed = companySchema.safeParse(values);

  if (!parsed.success) {
    return invalid(parsed.error, values);
  }

  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("companies").update(parsed.data).eq("id", id)
    : await supabase.from("companies").insert(parsed.data);

  if (error) {
    return { errors: {}, values, message: `Could not save: ${error.message}` };
  }

  redirect(`/admin/companies?saved=${id ? "updated" : "created"}`);
}

export async function deleteCompany(id: number) {
  await requireAdmin();

  const supabase = await createClient();

  // Like the Laravel app: a company still in use is deactivated, not deleted.
  // (Its users' profiles point at it, and tickets will in step 3.)
  const { count } = await supabase.from("profiles").select("id", { count: "exact", head: true }).eq("company_id", id);

  if (count) {
    redirect(`/admin/companies/${id}?error=in-use`);
  }

  // Deleting a company also deletes its systems (on delete cascade).
  await supabase.from("companies").delete().eq("id", id);

  redirect("/admin/companies?saved=deleted");
}
