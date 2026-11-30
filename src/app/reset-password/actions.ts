"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { formValues, invalid, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

const passwordSchema = z
  .object({
    password: z.string().min(8, "Use at least 8 characters."),
    password_confirmation: z.string(),
  })
  .refine((data) => data.password === data.password_confirmation, {
    path: ["password_confirmation"],
    message: "The passwords do not match.",
  });

/** Sets a new password for the user the reset link logged in. */
export async function updatePassword(_previous: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const parsed = passwordSchema.safeParse(values);

  // Never send passwords back to the browser, even to refill the form.
  if (!parsed.success) {
    return invalid(parsed.error, {});
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });

  if (error) {
    const message =
      error.code === "same_password"
        ? "Choose a password different from your current one."
        : "Your reset link has expired. Ask for a new one from the login page.";
    return { errors: {}, values: {}, message };
  }

  redirect("/dashboard?password=updated");
}
