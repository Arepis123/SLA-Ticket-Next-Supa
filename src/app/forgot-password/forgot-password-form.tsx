"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormField, Notice } from "@/components/app-ui";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { emptyFormState } from "@/lib/forms";
import { requestPasswordReset } from "./actions";

function BackToLogin() {
  return (
    <p className="text-center text-sm text-muted-foreground">
      Or, return to{" "}
      <Link href="/login" className="font-medium text-foreground underline-offset-4 hover:underline">
        log in
      </Link>
    </p>
  );
}

export function ForgotPasswordForm() {
  const [state, formAction] = useActionState(requestPasswordReset, emptyFormState);

  if (state.values.sent) {
    return (
      <>
        <Notice>If that email has an account, a link to reset the password is on its way. It expires in one hour.</Notice>
        <BackToLogin />
      </>
    );
  }

  return (
    <>
      <form action={formAction} className="flex flex-col gap-6">
        {state.message && <Notice tone="error">{state.message}</Notice>}

        <FormField label="Email address" error={state.errors.email}>
          <Input
            type="email"
            name="email"
            autoComplete="email"
            required
            autoFocus
            placeholder="email@example.com"
            defaultValue={state.values.email}
            aria-invalid={Boolean(state.errors.email)}
          />
        </FormField>

        <SubmitButton size="lg" className="w-full" pendingText="Sending…">
          Email password reset link
        </SubmitButton>
      </form>
      <BackToLogin />
    </>
  );
}
