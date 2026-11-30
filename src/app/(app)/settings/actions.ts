"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { formValues, invalid, requiredText, succeeded, type FormState } from "@/lib/forms";
import { EMAIL_TYPES, FONT_SIZES } from "@/lib/preferences";
import { createClient } from "@/lib/supabase/server";

/*
 * Settings for the logged-in user's own profile. Each writes with their own
 * Supabase client: the "Users update their own profile" policy limits it to
 * their row, and column grants limit it to name, muted_emails and font_size.
 */

export async function updateProfile(_previous: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  const values = formValues(formData);
  const parsed = z.object({ name: requiredText(255, "name") }).safeParse(values);

  if (!parsed.success) {
    return invalid(parsed.error, values);
  }

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ name: parsed.data.name }).eq("id", user.id);

  if (error) {
    return { errors: {}, values, message: "Could not save your profile." };
  }

  // The name shows in the sidebar on every page.
  revalidatePath("/", "layout");
  return succeeded("Profile saved.");
}

/**
 * Each email type the user may receive arrives as a switch; a switched-off
 * one is missing from the form data. Only types that reach this user are
 * touched, so a muted type they cannot see stays as it was.
 */
export async function updateNotifications(_previous: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  const offered = EMAIL_TYPES.filter((type) => type.reaches(user)).map((type) => type.value);
  const turnedOff = offered.filter((value) => formData.get(value) !== "on");
  const muted = [...user.mutedEmails.filter((value) => !offered.includes(value)), ...turnedOff];

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ muted_emails: muted }).eq("id", user.id);

  if (error) {
    return { errors: {}, values: {}, message: "Could not save your email settings." };
  }

  revalidatePath("/settings/notifications");
  return succeeded("Email settings saved.");
}

export async function updateFontSize(_previous: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  const values = formValues(formData);
  const parsed = z.object({ font_size: z.enum(FONT_SIZES.map((size) => size.value)) }).safeParse(values);

  if (!parsed.success) {
    return invalid(parsed.error, values);
  }

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ font_size: parsed.data.font_size }).eq("id", user.id);

  if (error) {
    return { errors: {}, values, message: "Could not save the text size." };
  }

  // The size is applied by the app layout, on every page.
  revalidatePath("/", "layout");
  return succeeded("Text size saved.");
}
