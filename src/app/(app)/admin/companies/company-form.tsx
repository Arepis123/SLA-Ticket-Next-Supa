"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormField, Notice, SwitchField } from "@/components/app-ui";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { emptyFormState } from "@/lib/forms";
import type { Tables } from "@/lib/database.types";
import { saveCompany } from "./actions";

/** Used by both "New client" and "Edit client". */
export function CompanyForm({ company }: { company?: Tables<"companies"> }) {
  const [state, formAction] = useActionState(saveCompany.bind(null, company?.id ?? null), emptyFormState);

  // After a failed save, show what was typed; otherwise the saved values.
  const value = (field: keyof Tables<"companies">) =>
    state.values[field] ?? (company?.[field] as string | null | undefined) ?? "";

  return (
    <form action={formAction}>
      <Card>
        <CardContent className="flex flex-col gap-6">
          {state.message && <Notice tone="error">{state.message}</Notice>}

          <FormField label="Company name" error={state.errors.name}>
            <Input name="name" defaultValue={value("name")} required aria-invalid={Boolean(state.errors.name)} />
          </FormField>

          <FormField label="Contact person" error={state.errors.contact_person}>
            <Input name="contact_person" defaultValue={value("contact_person")} />
          </FormField>

          <div className="grid gap-6 sm:grid-cols-2">
            <FormField label="Email" error={state.errors.email}>
              <Input type="email" name="email" defaultValue={value("email")} aria-invalid={Boolean(state.errors.email)} />
            </FormField>
            <FormField label="Phone" error={state.errors.phone}>
              <Input name="phone" defaultValue={value("phone")} />
            </FormField>
          </div>

          <SwitchField
            id="is_active"
            name="is_active"
            label="Active"
            hint="Inactive clients stay in reports but cannot submit new tickets."
            defaultChecked={state.values.name !== undefined ? state.values.is_active === "on" : (company?.is_active ?? true)}
          />
        </CardContent>
        <CardFooter className="justify-end gap-2">
          <Button variant="ghost" asChild>
            <Link href="/admin/companies">Cancel</Link>
          </Button>
          <SubmitButton>{company ? "Save changes" : "Create client"}</SubmitButton>
        </CardFooter>
      </Card>
    </form>
  );
}
