"use client";

import { useActionState } from "react";
import { TriangleAlert } from "lucide-react";
import { Callout, CheckboxField, FormField, Notice, SwitchField } from "@/components/app-ui";
import { SubmitButton } from "@/components/submit-button";
import { PriorityBadge } from "@/components/ticket-badges";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { emptyFormState, type FormState } from "@/lib/forms";
import { formatMinutes, WEEKDAYS } from "@/lib/sla";
import { PRIORITIES } from "@/lib/tickets";
import { addHoliday, saveOfficeHours, saveSettings, saveTargets } from "./actions";

type Policy = { priority: string; response_minutes: number; resolution_minutes: number; business_hours: boolean };

function Messages({ state }: { state: FormState }) {
  return (
    <>
      {state.success && <Notice>{state.success}</Notice>}
      {state.message && <Notice tone="error">{state.message}</Notice>}
    </>
  );
}

// Minutes stored, hours shown: 90 -> "1.5".
const asHours = (minutes: number) => String(Math.round((minutes / 60) * 100) / 100);

export function TargetsForm({ policies, hasOfficeHours }: { policies: Policy[]; hasOfficeHours: boolean }) {
  const [state, formAction] = useActionState(saveTargets, emptyFormState);
  const submitted = Object.keys(state.values).length > 0;

  return (
    <form action={formAction} className="flex flex-col">
      <div className="px-4 empty:hidden">
        <Messages state={state} />
      </div>
      {!hasOfficeHours && (
        <div className="px-4 pb-4">
          <Callout color="amber" icon={TriangleAlert}>
            No office hours are set, so every priority runs 24/7 until you add some below.
          </Callout>
        </div>
      )}
      <Table className="[&_td:first-child]:pl-4 [&_th:first-child]:pl-4">
        <TableHeader>
          <TableRow>
            <TableHead>Priority</TableHead>
            <TableHead>First response (hours)</TableHead>
            <TableHead>Resolution (hours)</TableHead>
            <TableHead>Clock</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="[&_td]:align-top">
          {PRIORITIES.map(({ value, label, description }) => {
            const policy = policies.find((row) => row.priority === value);
            const field = (name: string, minutes: number | undefined) =>
              state.values[`${value}_${name}`] ?? (minutes === undefined ? "" : asHours(minutes));

            return (
              <TableRow key={value}>
                <TableCell className="whitespace-normal">
                  <PriorityBadge priority={value} />
                  <div className="mt-1 max-w-56 text-muted-foreground">{description}</div>
                </TableCell>
                <TableCell>
                  <FormField hideLabel label={`${label} first response`} error={state.errors[`${value}_response`]} hint={policy && formatMinutes(policy.response_minutes)}>
                    <Input name={`${value}_response`} type="number" step="0.25" min="0.25" defaultValue={field("response", policy?.response_minutes)} className="max-w-32" />
                  </FormField>
                </TableCell>
                <TableCell>
                  <FormField hideLabel label={`${label} resolution`} error={state.errors[`${value}_resolution`]} hint={policy && formatMinutes(policy.resolution_minutes)}>
                    <Input name={`${value}_resolution`} type="number" step="0.25" min="0.25" defaultValue={field("resolution", policy?.resolution_minutes)} className="max-w-32" />
                  </FormField>
                </TableCell>
                <TableCell>
                  <SwitchField
                    id={`${value}_business_hours`}
                    name={`${value}_business_hours`}
                    label="Office hours"
                    hint="Off = 24/7"
                    defaultChecked={submitted ? state.values[`${value}_business_hours`] === "on" : policy?.business_hours}
                  />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <div className="flex justify-end border-t bg-muted/50 p-4">
        <SubmitButton>Save policies</SubmitButton>
      </div>
    </form>
  );
}

type Settings = { timezone: string; at_risk_threshold: number; auto_close_days: number; reminder_times: string[] };

export function SettingsForm({ settings }: { settings: Settings }) {
  const [state, formAction] = useActionState(saveSettings, emptyFormState);

  return (
    <form action={formAction} className="flex max-w-xl flex-col gap-4">
      <Messages state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="At-risk warning at (% of resolution time)" error={state.errors.at_risk_threshold}>
          <Input name="at_risk_threshold" type="number" min="1" max="99" defaultValue={state.values.at_risk_threshold ?? settings.at_risk_threshold} />
        </FormField>
        <FormField label="Timezone" error={state.errors.timezone} hint="Office hours, holidays and reminder times are in this timezone.">
          <Input name="timezone" defaultValue={state.values.timezone ?? settings.timezone} placeholder="Asia/Kuala_Lumpur" />
        </FormField>
        <FormField label="Close resolved tickets after (days)" error={state.errors.auto_close_days} hint="If the client neither confirms nor reopens. 0 = never.">
          <Input name="auto_close_days" type="number" min="0" max="365" defaultValue={state.values.auto_close_days ?? settings.auto_close_days} />
        </FormField>
        <FormField
          label="Client reminder times"
          error={state.errors.reminder_times}
          hint="Weekdays only. Clients get one email listing tickets waiting on them. Empty = off."
        >
          <Input
            name="reminder_times"
            placeholder="08:00, 14:00"
            // The database hands times back as "08:00:00".
            defaultValue={state.values.reminder_times ?? settings.reminder_times.map((time) => time.slice(0, 5)).join(", ")}
          />
        </FormField>
      </div>
      <div>
        <SubmitButton>Save</SubmitButton>
      </div>
    </form>
  );
}

export function OfficeHoursForm({ hours }: { hours: { weekday: number; opens_at: string; closes_at: string }[] }) {
  const [state, formAction] = useActionState(saveOfficeHours, emptyFormState);
  const submitted = Object.keys(state.values).length > 0;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <Messages state={state} />
      <ul className="flex flex-col divide-y rounded-lg border">
        {WEEKDAYS.map((name, index) => {
          const weekday = index + 1;
          const row = hours.find((day) => day.weekday === weekday);
          // The database hands times back as "09:00:00"; time inputs want "09:00".
          const time = (key: "opens" | "closes", stored: string | undefined, fallback: string) =>
            state.values[`day_${weekday}_${key}`] ?? stored?.slice(0, 5) ?? fallback;

          return (
            <li key={weekday} className="flex flex-wrap items-center gap-4 px-4 py-3 text-sm">
              <div className="w-32">
                <CheckboxField
                  id={`day_${weekday}_open`}
                  name={`day_${weekday}_open`}
                  label={name}
                  defaultChecked={submitted ? state.values[`day_${weekday}_open`] === "on" : Boolean(row)}
                />
              </div>
              <div className="flex items-center gap-2">
                <div className="w-32">
                  <Input type="time" name={`day_${weekday}_opens`} defaultValue={time("opens", row?.opens_at, "09:00")} aria-label={`${name} opens`} />
                </div>
                <span className="text-muted-foreground">to</span>
                <div className="w-32">
                  <Input type="time" name={`day_${weekday}_closes`} defaultValue={time("closes", row?.closes_at, "18:00")} aria-label={`${name} closes`} />
                </div>
              </div>
              {state.errors[`day_${weekday}`] && (
                <span className="text-sm text-destructive">{state.errors[`day_${weekday}`]![0]}</span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-muted-foreground">Unticked days are closed. Untick every day to run all SLA clocks 24/7.</p>
      <div>
        <SubmitButton>Save office hours</SubmitButton>
      </div>
    </form>
  );
}

export function HolidayForm() {
  const [state, formAction] = useActionState(addHoliday, emptyFormState);

  return (
    <form key={state.savedAt} action={formAction} className="flex flex-col gap-3">
      <Messages state={state} />
      <div className="flex flex-wrap items-start gap-3">
        <div className="w-44">
          <FormField label="Date" error={state.errors.date}>
            <Input type="date" name="date" required defaultValue={state.values.date} />
          </FormField>
        </div>
        <div className="w-64">
          <FormField label="Name" error={state.errors.name}>
            <Input name="name" required maxLength={100} placeholder="e.g. Deepavali" defaultValue={state.values.name} />
          </FormField>
        </div>
        <div className="pt-7">
          <SubmitButton variant="outline">Add holiday</SubmitButton>
        </div>
      </div>
    </form>
  );
}
