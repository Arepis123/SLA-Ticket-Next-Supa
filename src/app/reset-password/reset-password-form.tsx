"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormField, Notice } from "@/components/app-ui";
import { PasswordInput } from "@/components/password-input";
import { SubmitButton } from "@/components/submit-button";
import { emptyFormState } from "@/lib/forms";
import { updatePassword } from "./actions";

export function ResetPasswordForm() {
  const [state, formAction] = useActionState(updatePassword, emptyFormState);

  return (
    <>
      <form action={formAction} className="flex flex-col gap-6">
        {state.message && <Notice tone="error">{state.message}</Notice>}

        <FormField label="New password" error={state.errors.password} hint="At least 8 characters.">
          <PasswordInput name="password" autoComplete="new-password" placeholder="Password" required aria-invalid={Boolean(state.errors.password)} />
        </FormField>

        <FormField label="Confirm password" error={state.errors.password_confirmation}>
          <PasswordInput
            name="password_confirmation"
            autoComplete="new-password"
            placeholder="Confirm password"
            required
            aria-invalid={Boolean(state.errors.password_confirmation)}
          />
        </FormField>

        <SubmitButton size="lg" className="w-full">
          Save password
        </SubmitButton>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        <Link href="/dashboard" className="underline-offset-4 hover:underline">
          Back to the dashboard
        </Link>
      </p>
    </>
  );
}
