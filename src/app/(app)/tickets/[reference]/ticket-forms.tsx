"use client";

import { useActionState } from "react";
import { BadgeCheck, Check, Plus, Send, Undo2 } from "lucide-react";
import { Callout, FormField, Notice, SwitchField } from "@/components/app-ui";
import { FileInput } from "@/components/file-input";
import { RichTextEditor } from "@/components/rich-text-editor";
import { SubmitButton } from "@/components/submit-button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { emptyFormState } from "@/lib/forms";
import { PRIORITIES, STAFF_STATUSES, STATUS_LABELS, type TicketPriority, type TicketStatus } from "@/lib/tickets";
import { addComment, addWorkLog, confirmFix, reopenTicket, updateTicket } from "./actions";

type TicketRef = { ticketId: number; reference: string };

/** Reply box. Staff also get "internal note" and "reply and set status". */
export function ReplyForm({ ticketId, reference, staff }: TicketRef & { staff: boolean }) {
  const [state, formAction] = useActionState(addComment.bind(null, ticketId, reference), emptyFormState);

  return (
    // A new key after each success remounts the form, which clears it.
    <form key={state.savedAt} action={formAction} className="flex flex-col gap-3">
      {state.success && <Notice>{state.success}</Notice>}
      {state.message && <Notice tone="error">{state.message}</Notice>}

      <Card className="bg-muted/40">
        <CardHeader>
          <CardTitle>{staff ? "Reply" : "Add a reply"}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FormField label={staff ? "Reply" : "Add a reply"} hideLabel error={state.errors.body}>
            <Textarea
              name="body"
              rows={3}
              required
              defaultValue={state.values.body}
              placeholder={staff ? "Write a reply to the client, or switch on “Internal note” for team-only notes…" : "Add more details or answer our questions…"}
              aria-invalid={Boolean(state.errors.body)}
              className="bg-background"
            />
          </FormField>

          {staff && (
            <SwitchField
              id="is_internal"
              name="is_internal"
              label="Internal note"
              hint="Only your team can see internal notes."
              defaultChecked={state.values.is_internal === "on"}
            />
          )}

          <FileInput label={null} heading="Attach files" error={state.errors.files} />
        </CardContent>
        <CardFooter className="flex-wrap justify-between gap-3">
          {staff ? (
            <NativeSelect name="set_status" size="sm" defaultValue={state.values.set_status ?? ""} aria-label="Also set status" className="w-52">
              <NativeSelectOption value="">Keep status</NativeSelectOption>
              {STAFF_STATUSES.map((status) => (
                <NativeSelectOption key={status} value={status}>
                  Set to {STATUS_LABELS[status]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          ) : (
            <span />
          )}
          <SubmitButton size="sm" pendingText="Sending…">
            <Send data-icon="inline-start" /> Send reply
          </SubmitButton>
        </CardFooter>
      </Card>
    </form>
  );
}

export function WorkLogForm({ ticketId, reference }: TicketRef) {
  const [state, formAction] = useActionState(addWorkLog.bind(null, ticketId, reference), emptyFormState);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      {state.success && <Notice>{state.success}</Notice>}
      {state.message && <Notice tone="error">{state.message}</Notice>}

      <Card className="bg-muted/40">
        <CardHeader>
          <CardTitle>Add work log entry</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            {/* The editor keeps its own state, so it is remounted to clear it. */}
            <RichTextEditor key={state.savedAt} name="body" placeholder="Describe the work done…" invalid={Boolean(state.errors.body)} />
            {state.errors.body && <span className="text-sm text-destructive">{state.errors.body[0]}</span>}
            <span className="text-sm text-muted-foreground">Visible to the client.</span>
          </div>

          <FileInput key={state.savedAt} label={null} heading="Attach files" error={state.errors.files} />
        </CardContent>
        <CardFooter className="justify-end">
          <SubmitButton size="sm">
            <Plus data-icon="inline-start" /> Add entry
          </SubmitButton>
        </CardFooter>
      </Card>
    </form>
  );
}

/** Staff sidebar: status, priority and assignee. */
export function ManageForm({
  ticketId,
  reference,
  status,
  priority,
  assigneeId,
  staffList,
}: TicketRef & {
  status: TicketStatus;
  priority: TicketPriority;
  assigneeId: string | null;
  staffList: { id: string; name: string }[];
}) {
  const [state, formAction] = useActionState(updateTicket.bind(null, ticketId, reference), emptyFormState);

  return (
    // Keyed on the saved values, so the selects show what is actually stored
    // after a save, including changes the database made (e.g. a reopen).
    <form key={`${status}-${priority}-${assigneeId}`} action={formAction} className="flex flex-col gap-4">
      {state.success && <p className="text-sm text-green-700 dark:text-green-400">{state.success}</p>}
      {state.message && <p className="text-sm text-destructive">{state.message}</p>}

      <FormField label="Status">
        <NativeSelect name="status" defaultValue={status} className="w-full">
          {/* Only the client can reopen; staff see it as the current value. */}
          {status === "reopened" && <NativeSelectOption value="reopened">Reopened (by client)</NativeSelectOption>}
          {STAFF_STATUSES.map((value) => (
            <NativeSelectOption key={value} value={value}>
              {STATUS_LABELS[value]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>

      <FormField label="Priority">
        <NativeSelect name="priority" defaultValue={priority} className="w-full">
          {PRIORITIES.map((option) => (
            <NativeSelectOption key={option.value} value={option.value}>
              {option.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>

      <FormField label="Assignee">
        <NativeSelect name="assignee_id" defaultValue={assigneeId ?? ""} className="w-full">
          <NativeSelectOption value="">Unassigned</NativeSelectOption>
          {staffList.map((member) => (
            <NativeSelectOption key={member.id} value={member.id}>
              {member.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>

      <SubmitButton variant="outline" className="w-full">
        Save changes
      </SubmitButton>
    </form>
  );
}

/** Shown to the client while a ticket is resolved: confirm, or reopen with a reason. */
export function ResolutionPanel({ ticketId, reference }: TicketRef) {
  const [state, formAction] = useActionState(reopenTicket.bind(null, ticketId, reference), emptyFormState);

  return (
    <Callout
      color="green"
      icon={BadgeCheck}
      title="Our team has marked this issue as fixed"
      actions={
        <div className="flex w-full flex-col gap-4">
          <form action={confirmFix.bind(null, ticketId, reference)}>
            <SubmitButton size="sm" pendingText="Closing…">
              <Check data-icon="inline-start" /> Confirm fix
            </SubmitButton>
          </form>

          <form action={formAction} className="flex flex-col gap-3 border-t border-green-200 pt-4 dark:border-green-400/30">
            {state.message && <Notice tone="error">{state.message}</Notice>}
            <FormField label="Still not working?" error={state.errors.body}>
              <Textarea
                name="body"
                rows={3}
                defaultValue={state.values.body}
                placeholder="Tell us what is still wrong…"
                aria-invalid={Boolean(state.errors.body)}
                className="bg-background text-foreground"
              />
            </FormField>
            <div>
              <SubmitButton size="sm" variant="destructive" pendingText="Reopening…">
                <Undo2 data-icon="inline-start" /> Still not fixed
              </SubmitButton>
            </div>
          </form>
        </div>
      }
    >
      Please test it on your side. If it works, confirm below. If not, write what is still wrong and click “Still not fixed”.
    </Callout>
  );
}
