"use client";

import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { BadgeCheck, Check, Merge, Plus, Send, Undo2 } from "lucide-react";
import { Callout, FormField, Notice, SwitchField } from "@/components/app-ui";
import { FileInput } from "@/components/file-input";
import { RichTextEditor } from "@/components/rich-text-editor";
import { SubmitButton } from "@/components/submit-button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { emptyFormState } from "@/lib/forms";
import {
  CATEGORY_LABELS,
  needsResolutionType,
  PRIORITIES,
  resolutionTypesFor,
  STAFF_STATUSES,
  STATUS_LABELS,
  type ResolutionType,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
} from "@/lib/tickets";
import { addComment, addWorkLog, confirmFix, markEntriesSeen, mergeTicket, reopenTicket, updateTicket } from "./actions";

type TicketRef = { ticketId: number; reference: string };

/** What the fix-type rule needs to know about the ticket as it is now. */
type CurrentState = { status: TicketStatus; resolution_type: ResolutionType | null };

/**
 * "How was this ticket dealt with?", shown only when the chosen status needs
 * it (resolving, or closing a ticket that has no fix type yet). Laravel asks
 * in a modal; here it appears in the form, right under the status.
 */
function FixTypeField({ status, current, error, defaultValue }: { status: string; current: CurrentState; error?: string[]; defaultValue?: string }) {
  const [value, setValue] = useState(defaultValue ?? "");

  if (!status || !needsResolutionType(status as TicketStatus, current)) {
    return null;
  }

  const options = resolutionTypesFor(status as TicketStatus);
  const chosen = options.find((option) => option.value === value);

  return (
    <FormField label="Fix type" error={error} hint={chosen?.description ?? "Required to mark it " + STATUS_LABELS[status as TicketStatus] + "."}>
      <NativeSelect name="resolution_type" value={value} onChange={(event) => setValue(event.target.value)} required aria-invalid={Boolean(error)} className="w-full">
        <NativeSelectOption value="">How was it dealt with?</NativeSelectOption>
        {options.map((option) => (
          <NativeSelectOption key={option.value} value={option.value}>
            {option.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </FormField>
  );
}

/** Reply box. Staff also get "internal note" and "reply and set status". */
export function ReplyForm({ ticketId, reference, staff, merged = false, current }: TicketRef & { staff: boolean; merged?: boolean; current: CurrentState }) {
  // A merged ticket's status is managed on the ticket it was merged into.
  const canSetStatus = staff && !merged;
  const [state, formAction] = useActionState(addComment.bind(null, ticketId, reference), emptyFormState);
  const [setStatus, setSetStatus] = useState(state.values.set_status ?? "");
  // After a reply is sent the form is cleared (keyed on savedAt); the status choice goes with it.
  const [clearedAt, setClearedAt] = useState(state.savedAt);
  if (state.savedAt !== clearedAt) {
    setClearedAt(state.savedAt);
    setSetStatus("");
  }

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

          {canSetStatus && <FixTypeField key={setStatus} status={setStatus} current={current} error={state.errors.resolution_type} defaultValue={state.values.resolution_type} />}
        </CardContent>
        <CardFooter className="flex-wrap justify-between gap-3">
          {canSetStatus ? (
            <NativeSelect
              name="set_status"
              size="sm"
              value={setStatus}
              onChange={(event) => setSetStatus(event.target.value)}
              aria-label="Also set status"
              className="w-52"
            >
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

/** Staff sidebar: status (with fix type), priority, assignee, and corrections to system and type. */
export function ManageForm({
  ticketId,
  reference,
  status,
  resolutionType,
  priority,
  assigneeId,
  projectId,
  category,
  staffList,
  systems,
}: TicketRef & {
  status: TicketStatus;
  resolutionType: ResolutionType | null;
  priority: TicketPriority;
  assigneeId: string | null;
  projectId: number;
  category: TicketCategory;
  staffList: { id: string; name: string }[];
  /** The client's active systems, plus the current one so the picker always shows it. */
  systems: { id: number; name: string }[];
}) {
  const [state, formAction] = useActionState(updateTicket.bind(null, ticketId, reference), emptyFormState);
  const saved = `${status}-${resolutionType}-${priority}-${assigneeId}-${projectId}-${category}`;

  return (
    // Keyed on the saved values, so the selects show what is actually stored
    // after a save, including changes the database made (e.g. a reopen).
    <ManageFields key={saved} state={state} formAction={formAction} current={{ status, resolution_type: resolutionType }}>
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

      <FormField label="System" hint="Correct it if the client picked the wrong one.">
        <NativeSelect name="project_id" defaultValue={String(projectId)} className="w-full">
          {systems.map((system) => (
            <NativeSelectOption key={system.id} value={system.id}>
              {system.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>

      <FormField label="Type">
        <NativeSelect name="category" defaultValue={category} className="w-full">
          {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
            <NativeSelectOption key={value} value={value}>
              {label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
    </ManageFields>
  );
}

/** The manage form itself: the status select drives whether the fix type is asked for. */
function ManageFields({
  state,
  formAction,
  current,
  children,
}: {
  state: typeof emptyFormState;
  formAction: (formData: FormData) => void;
  current: CurrentState;
  children: ReactNode;
}) {
  const [status, setStatus] = useState(state.values.status ?? current.status);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {state.success && <p className="text-sm text-green-700 dark:text-green-400">{state.success}</p>}
      {state.message && <p className="text-sm text-destructive">{state.message}</p>}

      <FormField label="Status">
        <NativeSelect name="status" value={status} onChange={(event) => setStatus(event.target.value as TicketStatus)} className="w-full">
          {/* Only the client can reopen; staff see it as the current value. */}
          {current.status === "reopened" && <NativeSelectOption value="reopened">Reopened (by client)</NativeSelectOption>}
          {STAFF_STATUSES.map((value) => (
            <NativeSelectOption key={value} value={value}>
              {STATUS_LABELS[value]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>

      <FixTypeField key={status} status={status} current={current} error={state.errors.resolution_type} defaultValue={state.values.resolution_type} />

      {children}

      <SubmitButton variant="outline" className="w-full">
        Save changes
      </SubmitButton>
    </form>
  );
}

/**
 * "Merge into another ticket": for a duplicate report whose issue another
 * ticket already tracks. merge_ticket() in the database checks every rule.
 */
export function MergeForm({ ticketId, reference, candidates }: TicketRef & { candidates: { id: number; reference: string; title: string }[] }) {
  const [state, formAction] = useActionState(mergeTicket.bind(null, ticketId, reference), emptyFormState);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <FormField label="Original ticket" error={state.errors.into} hint="This ticket closes, its SLA clock stops, and its reporter follows the original from now on. You can unmerge later.">
        <NativeSelect name="into" defaultValue={state.values.into ?? ""} aria-invalid={Boolean(state.errors.into)} className="w-full">
          <NativeSelectOption value="">{candidates.length ? "Choose the ticket it duplicates…" : "No open tickets of this client"}</NativeSelectOption>
          {candidates.map((candidate) => (
            <NativeSelectOption key={candidate.id} value={candidate.id}>
              {candidate.reference} — {candidate.title}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <SubmitButton variant="outline" size="sm" pendingText="Merging…" disabled={!candidates.length}>
        <Merge data-icon="inline-start" /> Merge into this ticket
      </SubmitButton>
    </form>
  );
}

const SEEN_TICK_MS = 500;
const SEEN_DWELL_MS = 1500;
const SEEN_FLUSH_MS = 3000;

/** At least half of the element is on screen, or it fills half the screen (a long entry can never be half visible). */
function onScreen(element: Element): boolean {
  const rect = element.getBoundingClientRect();
  if (!rect.width || !rect.height) return false;

  const visible = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
  return visible >= rect.height / 2 || visible >= window.innerHeight / 2;
}

/**
 * Records which entries this user has actually looked at (Laravel's
 * entrySeen): an element marked data-seen="work_log-12" counts once it has
 * been on screen for 1.5 s while this tab is in front. Keys go to the server
 * in batches every 3 s.
 */
export function SeenTracker({ ticketId, children }: { ticketId: number; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dwell = new Map<string, number>();
    const queued = new Set<string>();
    const sent = new Set<string>();

    const tick = () => {
      if (document.visibilityState !== "visible" || !document.hasFocus()) return;

      root.current?.querySelectorAll<HTMLElement>("[data-seen]").forEach((element) => {
        const key = element.dataset.seen;
        if (!key || sent.has(key) || queued.has(key)) return;

        if (!onScreen(element)) {
          dwell.delete(key);
          return;
        }

        const time = (dwell.get(key) ?? 0) + SEEN_TICK_MS;

        if (time >= SEEN_DWELL_MS) {
          dwell.delete(key);
          queued.add(key);
        } else {
          dwell.set(key, time);
        }
      });
    };

    const flush = () => {
      if (!queued.size) return;

      const keys = [...queued];
      queued.clear();
      keys.forEach((key) => sent.add(key));
      void markEntriesSeen(ticketId, keys);
    };

    const ticker = setInterval(tick, SEEN_TICK_MS);
    const flusher = setInterval(flush, SEEN_FLUSH_MS);

    return () => {
      clearInterval(ticker);
      clearInterval(flusher);
      flush();
    };
  }, [ticketId]);

  return <div ref={root}>{children}</div>;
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
