"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { checkFiles, filesFrom, storeFiles } from "@/lib/attachments";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { formValues, invalid, requiredText, succeeded, type FormState } from "@/lib/forms";
import { cleanHtml, htmlToText } from "@/lib/sanitize";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { STAFF_STATUSES, type TicketPriority, type TicketStatus } from "@/lib/tickets";

/*
 * Every action receives the ticket id and reference bound in by the page, e.g.
 * addComment.bind(null, ticket.id, ticket.reference). They write with the
 * logged-in user's Supabase client, so the RLS policies from the step 4
 * migration decide what is allowed; the checks here are for friendly messages.
 *
 * revalidatePath() makes Next.js render the ticket page again, so the new
 * reply or status shows up in the same response.
 */

const refresh = (reference: string) => revalidatePath(`/tickets/${reference}`);

const commentSchema = z.object({
  body: requiredText(10000, "message"),
  is_internal: z
    .string()
    .optional()
    .transform((value) => value === "on"),
  set_status: z
    .enum(STAFF_STATUSES)
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export async function addComment(ticketId: number, reference: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  const staff = isStaff(user);

  const values = formValues(formData);
  const parsed = commentSchema.safeParse(values);

  if (!parsed.success) {
    return invalid(parsed.error, values);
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
  if (staff && parsed.data.set_status) {
    await supabase.from("tickets").update({ status: parsed.data.set_status }).eq("id", ticketId);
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
  priority: z.enum(["critical", "high", "medium", "low"]),
  assignee_id: z
    .string()
    .optional()
    .transform((value) => value || null),
});

/** The staff panel: status, priority and assignee, saved together. */
export async function updateTicket(ticketId: number, reference: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();

  if (!isStaff(user)) {
    return { errors: {}, values: {}, message: "Only staff can change tickets." };
  }

  const parsed = manageSchema.safeParse(formValues(formData));

  if (!parsed.success) {
    return invalid(parsed.error, {});
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("tickets")
    .update(parsed.data as { status: TicketStatus; priority: TicketPriority; assignee_id: string | null })
    .eq("id", ticketId);

  if (error) {
    // The trigger rejects assigning to someone who is not active staff.
    return { errors: {}, values: {}, message: error.message };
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
