"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { formValues, requiredText, succeeded, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { PRIORITIES } from "@/lib/tickets";

/*
 * Every change here is written with the admin's own login: the "Admins
 * change ..." policies allow it. The database then re-times open tickets by
 * itself (the *_retime triggers in the step 6 migration).
 */

const RETIMED = "Saved. Deadlines of open tickets have been recalculated.";

// "1.5" hours -> 90 minutes. Hours are friendlier to type than minutes.
const hours = (label: string) =>
  z.coerce
    .number({ error: `Enter the ${label} in hours.` })
    .positive(`The ${label} must be more than 0.`)
    .max(24 * 365, "That is more than a year.")
    .transform((value) => Math.round(value * 60));

export async function saveTargets(_previous: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const values = formValues(formData);
  const errors: FormState["errors"] = {};
  const rows = [];

  for (const { value: priority, label } of PRIORITIES) {
    const response = hours("first response time").safeParse(values[`${priority}_response`]);
    const resolution = hours("resolution time").safeParse(values[`${priority}_resolution`]);

    if (!response.success) errors[`${priority}_response`] = [response.error.issues[0].message];
    if (!resolution.success) errors[`${priority}_resolution`] = [resolution.error.issues[0].message];
    if (response.success && resolution.success && resolution.data < response.data) {
      errors[`${priority}_resolution`] = [`${label}: resolution cannot be shorter than the first response.`];
    }

    rows.push({
      priority,
      response_minutes: response.data ?? 0,
      resolution_minutes: resolution.data ?? 0,
      business_hours: values[`${priority}_business_hours`] === "on",
    });
  }

  if (Object.keys(errors).length) {
    return { errors, values };
  }

  const supabase = await createClient();

  for (const { priority, ...row } of rows) {
    const { error } = await supabase.from("sla_policies").update(row).eq("priority", priority);
    if (error) return { errors: {}, values, message: error.message };
  }

  revalidatePath("/", "layout");
  return succeeded(RETIMED);
}

const settingsSchema = z.object({
  at_risk_threshold: z.coerce.number().int().min(1, "Between 1 and 99.").max(99, "Between 1 and 99."),
  timezone: requiredText(60, "timezone"),
  auto_close_days: z.coerce.number().int().min(0, "0 or more.").max(365, "At most 365."),
  // "08:00, 14:00" -> ["08:00", "14:00"]. Empty turns the reminders off.
  reminder_times: z
    .string()
    .optional()
    .transform((value) => [...new Set((value ?? "").split(/[\s,]+/).filter(Boolean))].sort())
    .pipe(z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour times like 08:00, separated by commas.")).max(6, "At most 6 times.")),
});

export async function saveSettings(_previous: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const values = formValues(formData);
  const parsed = settingsSchema.safeParse(values);

  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("sla_settings").update(parsed.data).eq("id", true);

  if (error) {
    // The check_sla_timezone trigger rejects names Postgres does not know.
    const message = error.message.includes("time zone") ? `"${parsed.data.timezone}" is not a timezone Postgres knows.` : error.message;
    return { errors: { timezone: [message] }, values };
  }

  revalidatePath("/", "layout");
  return succeeded(RETIMED);
}

export async function saveOfficeHours(_previous: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const values = formValues(formData);
  const errors: FormState["errors"] = {};
  const open: { weekday: number; opens_at: string; closes_at: string }[] = [];

  for (let weekday = 1; weekday <= 7; weekday++) {
    if (values[`day_${weekday}_open`] !== "on") continue;

    const opens = values[`day_${weekday}_opens`];
    const closes = values[`day_${weekday}_closes`];

    if (!opens || !closes || closes <= opens) {
      errors[`day_${weekday}`] = ["Closing time must be after opening time."];
      continue;
    }
    open.push({ weekday, opens_at: opens, closes_at: closes });
  }

  if (Object.keys(errors).length) {
    return { errors, values };
  }

  const supabase = await createClient();
  const closedDays = [1, 2, 3, 4, 5, 6, 7].filter((day) => !open.some((row) => row.weekday === day));

  // Upsert = insert, or update if that weekday already has a row.
  const upsert = open.length ? await supabase.from("business_hours").upsert(open) : { error: null };
  const remove = closedDays.length ? await supabase.from("business_hours").delete().in("weekday", closedDays) : { error: null };

  if (upsert.error || remove.error) {
    return { errors: {}, values, message: (upsert.error ?? remove.error)!.message };
  }

  revalidatePath("/", "layout");
  return succeeded(open.length ? RETIMED : "Saved. With no office hours, every SLA clock now runs 24/7.");
}

const holidaySchema = z.object({
  date: z.iso.date("Pick a date."),
  name: requiredText(100, "name"),
});

export async function addHoliday(_previous: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const values = formValues(formData);
  const parsed = holidaySchema.safeParse(values);

  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("holidays").insert(parsed.data);

  if (error) {
    // 23505 = unique violation: the date is already a holiday.
    return { errors: error.code === "23505" ? { date: ["That date is already a holiday."] } : {}, values, message: error.code === "23505" ? undefined : error.message };
  }

  revalidatePath("/", "layout");
  return succeeded(`${parsed.data.name} added. Deadlines of open tickets have been recalculated.`);
}

export async function deleteHoliday(date: string) {
  await requireAdmin();
  const supabase = await createClient();
  await supabase.from("holidays").delete().eq("date", date);
  revalidatePath("/", "layout");
}
