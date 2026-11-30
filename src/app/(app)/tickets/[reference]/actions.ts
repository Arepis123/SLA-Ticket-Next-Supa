"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { checkFiles, filesFrom, storeFiles } from "@/lib/attachments";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { formValues, invalid, requiredText, succeeded, type FormState } from "@/lib/forms";
import { cleanHtml, htmlToText } from "@/lib/sanitize";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";
import { CATEGORY_LABELS, needsResolutionType, PRIORITIES, RESOLUTION_TYPES, resolutionTypesFor, STAFF_STATUSES } from "@/lib/tickets";

/*
 * Every action receives the ticket id and reference bound in by the page, e.g.
 * addComment.bind(null, ticket.id, ticket.reference). They write with the
 * logged-in user's Supabase client, so the RLS policies from the step 4
 * migration decide what is allowed; the checks here are for friendly messages.
 *
 * revalidatePath() makes Next.js render the ticket page again, so the new
 * reply or status shows up in the same response.
 */

type TicketUpdate = Database["public"]["Tables"]["tickets"]["Update"];
type ResolutionType = Database["public"]["Enums"]["ticket_resolution_type"];

const refresh = (reference: string) => revalidatePath(`/tickets/${reference}`);

/** An optional select: "" or missing becomes undefined. */
const optionalChoice = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .enum(values)
    .optional()
    .or(z.literal("").transform(() => undefined));

const RESOLUTION_VALUES = RESOLUTION_TYPES.map((type) => type.value) as [string, ...string[]];

const commentSchema = z.object({
  body: requiredText(10000, "message"),
  is_internal: z
    .string()
    .optional()
    .transform((value) => value === "on"),
  set_status: optionalChoice(STAFF_STATUSES),
  resolution_type: optionalChoice(RESOLUTION_VALUES),
});

const FIX_TYPE_REQUIRED = "Choose how this ticket was dealt with.";

/**
 * The fix type to save with a status change, or an error when staff left it
 * out (or picked "Not related" for a resolve). The database checks the same
 * rule; this gives the form a message next to the field.
 */
async function fixTypeFor(
  ticketId: number,
  status: (typeof STAFF_STATUSES)[number] | undefined,
  chosen: string | undefined,
): Promise<{ value: ResolutionType | undefined } | { error: string }> {
  if (!status) return { value: undefined };

  const supabase = await createClient();
  const { data: ticket } = await supabase.from("tickets").select("status, resolution_type").eq("id", ticketId).single();

  if (!ticket || !needsResolutionType(status, ticket)) {
    return { value: undefined };
  }

  const allowed = resolutionTypesFor(status).find((type) => type.value === chosen);
  return allowed ? { value: allowed.value } : { error: FIX_TYPE_REQUIRED };
}

export async function addComment(ticketId: number, reference: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  const staff = isStaff(user);

  const values = formValues(formData);
  const parsed = commentSchema.safeParse(values);

  if (!parsed.success) {
    return invalid(parsed.error, values);
  }

  const setStatus = staff ? parsed.data.set_status : undefined;
  const fixType = await fixTypeFor(ticketId, setStatus, parsed.data.resolution_type);

  if ("error" in fixType) {
    return { errors: { resolution_type: [fixType.error] }, values };
  }

  const files = await checkFiles(filesFrom(formData));

  if ("error" in files) {
    return { errors: { files: [files.error] }, values };
  }

  const internal = staff && parsed.data.is_internal;
  const supabase = await createClient();

  const { data: comment, error } = await supabase
    .from("ticket_comments")
    .insert({ ticket_id: ticketId, body: parsed.data.body, is_internal: internal })
    .select("id")
    .single();

  if (error) {
    return { errors: {}, values, message: "Could not post your message. The ticket may be closed." };
  }

  const failed = await storeFiles(supabase, { ticketId, commentId: comment.id }, files.files);

  // Staff can reply and change the status in one go ("Reply and resolve").
  if (setStatus) {
    const { error: statusError } = await supabase
      .from("tickets")
      .update(fixType.value ? { status: setStatus, resolution_type: fixType.value } : { status: setStatus })
      .eq("id", ticketId);

    if (statusError) {
      refresh(reference);
      // The reply is saved, so the form is cleared (savedAt) even though the status failed.
      return { errors: {}, values: {}, savedAt: Date.now(), message: `Reply sent, but the status was not changed: ${statusError.message}` };
    }
  }

  refresh(reference);
  return succeeded(withFiles(internal ? "Internal note added." : "Reply sent.", failed));
}

export async function addWorkLog(ticketId: number, reference: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();

  if (!isStaff(user)) {
    return { errors: {}, values: {}, message: "Only staff can log work." };
  }

  const body = cleanHtml(String(formData.get("body") ?? ""));

  if (!htmlToText(body)) {
    return { errors: { body: ["Please enter a work log entry."] }, values: {} };
  }

  const files = await checkFiles(filesFrom(formData));

  if ("error" in files) {
    return { errors: { files: [files.error] }, values: {} };
  }

  const supabase = await createClient();
  const { data: workLog, error } = await supabase.from("ticket_work_logs").insert({ ticket_id: ticketId, body }).select("id").single();

  if (error) {
    return { errors: {}, values: {}, message: `Could not save: ${error.message}` };
  }

  const failed = await storeFiles(supabase, { ticketId, workLogId: workLog.id }, files.files);

  refresh(reference);
  return succeeded(withFiles("Work log entry added.", failed));
}

const manageSchema = z.object({
  // "reopened" is accepted only so that saving a reopened ticket's priority
  // or assignee does not fail; the panel never offers it as a new status.
  status: z.enum([...STAFF_STATUSES, "reopened"]),
  priority: z.enum(PRIORITIES.map((option) => option.value) as [string, ...string[]]),
  assignee_id: z
    .string()
    .optional()
    .transform((value) => value || null),
  // Corrections for when the client filed it under the wrong system or type.
  // The database only accepts an active system of the same client.
  project_id: z.coerce.number().int().positive(),
  category: z.enum(Object.keys(CATEGORY_LABELS) as [string, ...string[]]),
  resolution_type: optionalChoice(RESOLUTION_VALUES),
});

/** The staff panel: status, fix type, priority, assignee, system and type, saved together. */
export async function updateTicket(ticketId: number, reference: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();

  if (!isStaff(user)) {
    return { errors: {}, values: {}, message: "Only staff can change tickets." };
  }

  const values = formValues(formData);
  const parsed = manageSchema.safeParse(values);

  if (!parsed.success) {
    return invalid(parsed.error, values);
  }

  const { resolution_type: chosenFix, ...changes } = parsed.data;
  const fixType = changes.status === "reopened" ? { value: undefined } : await fixTypeFor(ticketId, changes.status, chosenFix);

  if ("error" in fixType) {
    return { errors: { resolution_type: [fixType.error] }, values };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("tickets")
    .update({
      ...(changes as Pick<TicketUpdate, "status" | "priority" | "assignee_id" | "project_id" | "category">),
      ...(fixType.value ? { resolution_type: fixType.value } : {}),
    })
    .eq("id", ticketId);

  if (error) {
    // The trigger's messages (inactive assignee, merged ticket, wrong system) are written for people.
    return { errors: {}, values, message: error.message };
  }

  refresh(reference);
  return succeeded("Ticket updated.");
}

export async function assignToMe(ticketId: number, reference: string) {
  const user = await getCurrentUser();

  if (isStaff(user)) {
    const supabase = await createClient();
    await supabase.from("tickets").update({ assignee_id: user.id }).eq("id", ticketId);
    refresh(reference);
  }
}

/**
 * RLS only lets staff delete their own, so someone else's id deletes nothing.
 * The attachment rows go with it (on delete cascade), but the files in
 * Storage do not, so they are removed here, like the Laravel app did.
 */
export async function deleteComment(commentId: number, reference: string) {
  await deleteWithFiles("ticket_comments", "comment_id", commentId);
  refresh(reference);
}

export async function deleteWorkLog(workLogId: number, reference: string) {
  await deleteWithFiles("ticket_work_logs", "work_log_id", workLogId);
  refresh(reference);
}

async function deleteWithFiles(table: "ticket_comments" | "ticket_work_logs", column: "comment_id" | "work_log_id", id: number) {
  const supabase = await createClient();

  // Read the file paths first: after the delete their rows are gone.
  const { data: attachments } = await supabase.from("ticket_attachments").select("path").eq(column, id);
  const { data: deleted } = await supabase.from(table).delete().eq("id", id).select("id");

  // Only clean up when the delete really happened (it was theirs to delete).
  if (deleted?.length && attachments?.length) {
    await createAdminClient()
      .storage.from("attachments")
      .remove(attachments.map((attachment) => attachment.path));
  }
}

/** "Reply sent." or "Reply sent, but 1 file could not be uploaded." */
function withFiles(message: string, failed: number): string {
  if (!failed) return message;
  return `${message.slice(0, -1)}, but ${failed === 1 ? "1 file" : `${failed} files`} could not be uploaded.`;
}

/** Client: "Yes, it's fixed". Calls the respond_to_resolution database function. */
export async function confirmFix(ticketId: number, reference: string) {
  const supabase = await createClient();
  await supabase.rpc("respond_to_resolution", { p_ticket_id: ticketId, p_accept: true });
  revalidatePath(`/tickets/${reference}`);
}

/** Client: "No, it's still broken", with what is still wrong. */
export async function reopenTicket(ticketId: number, reference: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const parsed = z.object({ body: requiredText(10000, "reason") }).safeParse(values);

  if (!parsed.success) {
    return { errors: { body: ["Please tell us what is still not working before reopening."] }, values };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("respond_to_resolution", {
    p_ticket_id: ticketId,
    p_accept: false,
    p_message: parsed.data.body,
  });

  if (error) {
    // The function's own messages ("not waiting for your confirmation") are written for people.
    return { errors: {}, values, message: error.message };
  }

  refresh(reference);
  return succeeded("Ticket reopened. Our team has been notified.");
}

// ---------------------------------------------------------------------------
// Merging duplicates
// ---------------------------------------------------------------------------

/** Fold this ticket into the one it duplicates. merge_ticket() checks the caller and every rule. */
export async function mergeTicket(ticketId: number, reference: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();

  if (!isStaff(user)) {
    return { errors: {}, values: {}, message: "Only staff can merge tickets." };
  }

  const values = formValues(formData);
  const parsed = z.object({ into: z.coerce.number({ error: "Pick the ticket this one duplicates." }).int().positive("Pick the ticket this one duplicates.") }).safeParse(values);

  if (!parsed.success) {
    return invalid(parsed.error, values);
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("merge_ticket", { p_ticket_id: ticketId, p_into_id: parsed.data.into });

  if (error) {
    return { errors: { into: [error.message] }, values };
  }

  refresh(reference);
  return succeeded("Merged. Updates now happen on the other ticket.");
}

/** Undo a merge: the ticket reopens and its SLA clock resumes. */
export async function unmergeTicket(ticketId: number, reference: string) {
  const user = await getCurrentUser();

  if (isStaff(user)) {
    const supabase = await createClient();
    await supabase.rpc("unmerge_ticket", { p_ticket_id: ticketId });
    refresh(reference);
  }
}

// ---------------------------------------------------------------------------
// Seen tracking
// ---------------------------------------------------------------------------

/**
 * The page reports entries that sat on screen long enough to count as seen,
 * as keys like "work_log-12". mark_entries_seen() keeps only entries of this
 * ticket the user may see and did not write. No revalidate: nothing on the
 * user's own page changes.
 */
export async function markEntriesSeen(ticketId: number, keys: string[]) {
  if (!Array.isArray(keys) || !keys.length) return;

  const clean = keys.filter((key): key is string => typeof key === "string" && /^(comment|activity|work_log)-\d{1,18}$/.test(key)).slice(0, 200);

  if (clean.length) {
    const supabase = await createClient();
    await supabase.rpc("mark_entries_seen", { p_ticket_id: ticketId, p_keys: clean });
  }
}
