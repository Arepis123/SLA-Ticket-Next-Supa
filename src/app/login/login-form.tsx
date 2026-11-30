"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { FormField } from "@/components/app-ui";
import { PasswordInput } from "@/components/password-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { login, type LoginState } from "./actions";

const initialState: LoginState = { error: null, email: "" };

export function LoginForm({ notice }: { notice: string | null }) {
  // state: what the action last returned. pending: true while it runs.
  const [state, formAction, pending] = useActionState(login, initialState);
  const message = state.error ?? notice;

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <FormField label="Email address">
        <Input type="email" name="email" required autoFocus autoComplete="email" placeholder="email@example.com" defaultValue={state.email} />
      </FormField>

      <div className="relative">
        <FormField label="Password">
          <PasswordInput name="password" required autoComplete="current-password" placeholder="Password" aria-invalid={Boolean(message) || undefined} />
        </FormField>
        <Link href="/forgot-password" className="absolute top-0 right-0 text-sm underline-offset-4 hover:underline">
          Forgot your password?
        </Link>
      </div>

      {message && (
        <p role="alert" className="-mt-3 text-sm text-destructive">
          {message}
        </p>
      )}

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" data-icon="inline-start" />}
        {pending ? "Logging in…" : "Log in"}
      </Button>
    </form>
  );
}
