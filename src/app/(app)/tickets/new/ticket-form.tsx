"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Clock, Send } from "lucide-react";
import { FormField, Notice } from "@/components/app-ui";
import { FileInput } from "@/components/file-input";
import { GuidedTour, type TourStep } from "@/components/guided-tour";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldContent, FieldDescription, FieldLabel, FieldLegend, FieldSet, FieldTitle } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { emptyFormState } from "@/lib/forms";
import { formatMinutes } from "@/lib/sla";
import { CATEGORY_LABELS, ENVIRONMENT_LABELS, PRIORITIES } from "@/lib/tickets";
import { createTicket } from "./actions";

type Target = { priority: string; response_minutes: number; resolution_minutes: number };

export function TicketForm({
  systems,
  targets,
  tour,
  sample,
}: {
  systems: { id: number; name: string }[];
  targets: Target[];
  /** Steps of the guided tour, when it should be shown. */
  tour?: TourStep[];
  /** The example report shown in the form during the tour. */
  sample?: Record<string, string>;
}) {
  const [state, formAction] = useActionState(createTicket, emptyFormState);
  const [touring, setTouring] = useState(Boolean(tour && sample));
  // During the tour the form shows an example of a helpful report; afterwards it is empty again.
  const v = touring && sample ? { ...sample, project_id: String(systems[0]?.id ?? "") } : state.values;
  const [priority, setPriority] = useState(v.priority ?? "medium");
  const target = targets.find((row) => row.priority === priority);

  const endTour = () => {
    setTouring(false);
    setPriority(state.values.priority ?? "medium");
  };

  return (
    // A new key when the tour ends remounts the fields, which drops the example.
    <form key={touring ? "tour" : "form"} action={formAction} className="flex flex-col gap-6">
      {touring && tour && <GuidedTour tour="report-bug" steps={tour} onEnd={endTour} />}
      {state.message && <Notice tone="error">{state.message}</Notice>}

      <Card>
        <CardContent className="flex flex-col gap-6">
          <div data-tour="ticket-basics" className="flex flex-col gap-6">
          <FormField label="Which system has the problem?" error={state.errors.project_id}>
            {/* With a single system there is nothing to choose, so it is preselected. */}
            <NativeSelect
              name="project_id"
              defaultValue={v.project_id ?? (systems.length === 1 ? String(systems[0].id) : "")}
              required
              aria-invalid={Boolean(state.errors.project_id)}
              className="w-full"
            >
              <NativeSelectOption value="">Choose a system…</NativeSelectOption>
              {systems.map((system) => (
                <NativeSelectOption key={system.id} value={system.id}>
                  {system.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </FormField>

          <FormField label="Summary" error={state.errors.title}>
            <Input
              name="title"
              defaultValue={v.title}
              placeholder="e.g. Invoice PDF shows wrong total"
              maxLength={200}
              required
              aria-invalid={Boolean(state.errors.title)}
            />
          </FormField>
          </div>

          <div data-tour="ticket-type" className="grid gap-6 sm:grid-cols-2">
            <FormField label="Type of issue" error={state.errors.category}>
              <NativeSelect name="category" defaultValue={v.category ?? "bug"} className="w-full">
                {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                  <NativeSelectOption key={value} value={value}>
                    {label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Environment" error={state.errors.environment}>
              <NativeSelect name="environment" defaultValue={v.environment ?? "production"} className="w-full">
                {Object.entries(ENVIRONMENT_LABELS).map(([value, label]) => (
                  <NativeSelectOption key={value} value={value}>
                    {label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </FormField>
          </div>

          <FieldSet data-tour="ticket-severity">
            <FieldLegend variant="label">How severe is it?</FieldLegend>
            {/* Radio "cards": the whole box is the label, so clicking anywhere picks it. */}
            <RadioGroup name="priority" value={priority} onValueChange={setPriority} className="grid gap-3 sm:grid-cols-2">
              {PRIORITIES.map((option) => (
                <FieldLabel key={option.value} htmlFor={`priority-${option.value}`}>
                  <Field orientation="horizontal">
                    <FieldContent>
                      <FieldTitle>{option.label}</FieldTitle>
                      <FieldDescription>{option.description}</FieldDescription>
                    </FieldContent>
                    <RadioGroupItem value={option.value} id={`priority-${option.value}`} />
                  </Field>
                </FieldLabel>
              ))}
            </RadioGroup>
            {state.errors.priority && <span className="text-sm text-destructive">{state.errors.priority[0]}</span>}
            {target && (
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Clock className="size-3.5" />
                Target: first response within {formatMinutes(target.response_minutes)}, fix within {formatMinutes(target.resolution_minutes)}.
              </p>
            )}
          </FieldSet>
        </CardContent>
      </Card>

      <Card data-tour="ticket-details">
        <CardContent className="flex flex-col gap-6">
          <FormField
            label="What happened?"
            error={state.errors.description}
            hint="Describe the problem and what you expected to happen instead. Include any error message."
          >
            <Textarea name="description" defaultValue={v.description} rows={5} required aria-invalid={Boolean(state.errors.description)} />
          </FormField>

          <FormField label="Steps to reproduce" badge="Optional" error={state.errors.steps_to_reproduce}>
            <Textarea name="steps_to_reproduce" defaultValue={v.steps_to_reproduce} rows={4} placeholder={"1. Go to …\n2. Click …\n3. See error"} />
          </FormField>

          <FileInput error={state.errors.files} />
        </CardContent>
      </Card>

      <div data-tour="ticket-submit" className="flex items-center justify-end gap-3">
        <Button variant="ghost" asChild>
          <Link href="/tickets">Cancel</Link>
        </Button>
        <SubmitButton pendingText="Submitting…">
          <Send data-icon="inline-start" /> Submit ticket
        </SubmitButton>
      </div>
    </form>
  );
}
