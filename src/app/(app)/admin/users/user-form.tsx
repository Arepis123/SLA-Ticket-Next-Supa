"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { CheckboxField, FormField, Notice, SwitchField } from "@/components/app-ui";
import { PasswordInput } from "@/components/password-input";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { emptyFormState } from "@/lib/forms";
import type { Tables } from "@/lib/database.types";
import { createUser, updateUser } from "./actions";

type Company = Pick<Tables<"companies">, "id" | "name">;

const ROLE_OPTIONS = [
  { value: "client", label: "Client" },
  { value: "internal", label: "Internal" },
  { value: "admin", label: "Admin" },
] as const;

export function UserForm({
  user,
  companies,
  isSelf = false,
  defaultCompanyId,
}: {
  user?: Tables<"profiles">;
  companies: Company[];
  isSelf?: boolean;
  defaultCompanyId?: string;
}) {
  const [state, formAction] = useActionState(user ? updateUser.bind(null, user.id) : createUser, emptyFormState);
  const submitted = state.values.name !== undefined;

  // The client fields only make sense for clients, so the form tracks the
  // chosen role in React state to show or hide them as it changes.
  const [role, setRole] = useState(state.values.role ?? user?.role ?? "client");
  const [sendLink, setSendLink] = useState(!user && state.values.send_reset_link === "on");

  const value = (field: "name" | "email" | "company_id") =>
    state.values[field] ?? user?.[field]?.toString() ?? (field === "company_id" ? (defaultCompanyId ?? "") : "");

  return (
    <form action={formAction}>
      <Card>
        <CardContent className="flex flex-col gap-6">
          {state.message && <Notice tone="error">{state.message}</Notice>}

          <FormField label="Name" error={state.errors.name}>
            <Input name="name" defaultValue={value("name")} required aria-invalid={Boolean(state.errors.name)} />
          </FormField>
          <FormField label="Email" error={state.errors.email}>
            <Input type="email" name="email" defaultValue={value("email")} required aria-invalid={Boolean(state.errors.email)} />
          </FormField>

          {isSelf ? (
            // You cannot change your own role; send it along unchanged.
            <input type="hidden" name="role" value="admin" />
          ) : (
            // A segmented control, like <flux:radio.group variant="segmented">: plain radios styled as one bar.
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">Role</legend>
              <div className="inline-flex w-fit rounded-lg bg-muted p-1">
                {ROLE_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className="cursor-pointer rounded-md px-3 py-1 text-sm font-medium text-muted-foreground transition-colors has-checked:bg-background has-checked:text-foreground has-checked:shadow-sm has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
                  >
                    <input
                      type="radio"
                      name="role"
                      value={option.value}
                      checked={role === option.value}
                      onChange={() => setRole(option.value)}
                      className="sr-only"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
              {state.errors.role && <span className="text-sm text-destructive">{state.errors.role[0]}</span>}
            </fieldset>
          )}

          {role === "client" && (
            <>
              <FormField label="Client company" error={state.errors.company_id}>
                <NativeSelect name="company_id" defaultValue={value("company_id")} aria-invalid={Boolean(state.errors.company_id)} className="w-full">
                  <NativeSelectOption value="">Choose client…</NativeSelectOption>
                  {companies.map((company) => (
                    <NativeSelectOption key={company.id} value={company.id}>
                      {company.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </FormField>
              <SwitchField
                id="is_client_admin"
                name="is_client_admin"
                label="Client admin"
                hint="Sees and can reply to every ticket of their company, not only the ones they reported."
                defaultChecked={submitted ? state.values.is_client_admin === "on" : (user?.is_client_admin ?? false)}
              />
            </>
          )}

          {!user && (
            <CheckboxField
              id="send_reset_link"
              name="send_reset_link"
              label="Email the user a link to set their own password"
              hint="You never see their password. The link expires in one hour; send another from their page if needed."
              checked={sendLink}
              onCheckedChange={(checked) => setSendLink(checked === true)}
            />
          )}

          {!sendLink && (
            <FormField
              label={user ? "New password" : "Password"}
              error={state.errors.password}
              hint={user ? "Leave blank to keep the current password." : "At least 8 characters. Share it with the user securely."}
            >
              <PasswordInput name="password" autoComplete="new-password" required={!user} aria-invalid={Boolean(state.errors.password)} />
            </FormField>
          )}

          {isSelf ? (
            <input type="hidden" name="is_active" value="on" />
          ) : (
            <SwitchField
              id="is_active"
              name="is_active"
              label="Active"
              hint="Inactive users cannot sign in."
              defaultChecked={submitted ? state.values.is_active === "on" : (user?.is_active ?? true)}
            />
          )}
        </CardContent>
        <CardFooter className="justify-end gap-2">
          <Button variant="ghost" asChild>
            <Link href="/admin/users">Cancel</Link>
          </Button>
          <SubmitButton>{user ? "Save changes" : "Create user"}</SubmitButton>
        </CardFooter>
      </Card>
    </form>
  );
}
