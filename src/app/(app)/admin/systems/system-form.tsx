"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormField, Notice, SwitchField } from "@/components/app-ui";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { emptyFormState } from "@/lib/forms";
import type { Tables } from "@/lib/database.types";
import { saveSystem } from "./actions";

type Company = Pick<Tables<"companies">, "id" | "name">;

export function SystemForm({
  system,
  companies,
  defaultCompanyId,
}: {
  system?: Tables<"projects">;
  companies: Company[];
  defaultCompanyId?: string;
}) {
  const [state, formAction] = useActionState(saveSystem.bind(null, system?.id ?? null), emptyFormState);
  const submitted = state.values.name !== undefined;

  const value = (field: keyof Tables<"projects">) =>
    state.values[field] ?? (system?.[field] as string | number | null | undefined)?.toString() ?? "";

  return (
    <form action={formAction}>
      <Card>
        <CardContent className="flex flex-col gap-6">
          {state.message && <Notice tone="error">{state.message}</Notice>}

          <FormField label="Client" error={state.errors.company_id}>
            <NativeSelect
              name="company_id"
              defaultValue={submitted || system ? value("company_id") : (defaultCompanyId ?? "")}
              required
              aria-invalid={Boolean(state.errors.company_id)}
              className="w-full"
            >
              <NativeSelectOption value="">Choose a client…</NativeSelectOption>
              {companies.map((company) => (
                <NativeSelectOption key={company.id} value={company.id}>
                  {company.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </FormField>

          <div className="grid gap-6 sm:grid-cols-[1fr_10rem]">
            <FormField label="Name" error={state.errors.name}>
              <Input name="name" defaultValue={value("name")} required aria-invalid={Boolean(state.errors.name)} />
            </FormField>
            <FormField label="Code" error={state.errors.code} hint="Short, e.g. POS">
              <Input name="code" defaultValue={value("code")} maxLength={20} />
            </FormField>
          </div>

          <FormField label="URL" error={state.errors.url}>
            <Input type="url" name="url" defaultValue={value("url")} placeholder="https://" aria-invalid={Boolean(state.errors.url)} />
          </FormField>

          <FormField label="Description" badge="Optional" error={state.errors.description}>
            <Textarea name="description" rows={3} defaultValue={value("description")} />
          </FormField>

          <SwitchField
            id="is_active"
            name="is_active"
            label="Active"
            hint="Clients can only report tickets against active systems."
            defaultChecked={submitted ? state.values.is_active === "on" : (system?.is_active ?? true)}
          />
        </CardContent>
        <CardFooter className="justify-end gap-2">
          <Button variant="ghost" asChild>
            <Link href="/admin/systems">Cancel</Link>
          </Button>
          <SubmitButton>{system ? "Save changes" : "Create system"}</SubmitButton>
        </CardFooter>
      </Card>
    </form>
  );
}
