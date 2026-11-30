"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { formValues, invalid, requiredText, succeeded, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { VIEW_FILTER_KEYS } from "@/lib/ticket-filters";

/*
 * Saved views: named ticket-list filters, private to whoever saved them. The
 * saved_views policies keep each user to their own rows, and a trigger caps
 * them at 20.
 */

const saveViewSchema = z.object({
  name: requiredText(60, "name"),
  filters: z.string(),
});

export async function saveView(_previous: FormState, formData: FormData): Promise<FormState> {
  await getCurrentUser();

  const values = formValues(formData);
  const parsed = saveViewSchema.safeParse(values);

  if (!parsed.success) {
    return invalid(parsed.error, values);
  }

  // Keep only known filter keys with string values, whatever the browser sent.
  let filters: Record<string, string> = {};
  try {
    const raw = JSON.parse(parsed.data.filters) as Record<string, unknown>;
    filters = Object.fromEntries(
      VIEW_FILTER_KEYS.flatMap((key) => (typeof raw[key] === "string" && raw[key] ? [[key, (raw[key] as string).slice(0, 200)]] : [])),
    );
  } catch {
    return { errors: {}, values, message: "Those filters could not be saved." };
  }

  if (!Object.keys(filters).length) {
    return { errors: { name: ["Filter the list first, then save it as a view."] }, values };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("saved_views").insert({ name: parsed.data.name, filters });

  if (error) {
    // 23505: unique (user_id, name). The 20-view limit raises its own message.
    const message = error.code === "23505" ? "You already have a view with that name." : error.message;
    return { errors: { name: [message] }, values };
  }

  revalidatePath("/tickets");
  return succeeded("View saved.");
}

/** RLS only lets users delete their own, so another user's id deletes nothing. */
export async function deleteView(id: number) {
  await getCurrentUser();

  const supabase = await createClient();
  await supabase.from("saved_views").delete().eq("id", id);

  revalidatePath("/tickets");
}
