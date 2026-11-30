import { z } from "zod";

/**
 * What a form's Server Action returns when it does not redirect: the error
 * messages per field, plus what was typed so the form can show it again
 * (React clears a form after its action runs).
 */
export type FormState = {
  errors: Record<string, string[] | undefined>;
  message?: string;
  values: Record<string, string>;
  /** Set when the action worked and the form stays on the page, e.g. "Reply sent." */
  success?: string;
  /** Changes on every success; use it as a React key to clear the form's fields. */
  savedAt?: number;
};

/** The action worked: show a message and clear the form. */
export function succeeded(message: string): FormState {
  return { errors: {}, values: {}, success: message, savedAt: Date.now() };
}

export const emptyFormState: FormState = { errors: {}, values: {} };

/** Everything the browser submitted, as plain strings. */
export function formValues(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};

  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && !key.startsWith("$ACTION")) {
      values[key] = value;
    }
  }

  return values;
}

/** Validation failed: send the errors and the typed values back to the form. */
export function invalid(error: z.ZodError, values: Record<string, string>): FormState {
  return { errors: z.flattenError(error).fieldErrors, values };
}

// Reusable field rules, like Laravel's 'nullable|string|max:255'.
// Empty or missing both become null.
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be at most ${max} characters.`)
    .optional()
    .transform((value) => (value ? value : null));

export const requiredText = (max: number, label: string) =>
  z.string().trim().min(1, `The ${label} is required.`).max(max, `Must be at most ${max} characters.`);

// An unchecked checkbox is simply missing from the form data.
export const checkbox = z
  .string()
  .optional()
  .transform((value) => value === "on");

/**
 * Makes user input safe inside a Supabase `.or()` / `.ilike()` filter:
 * escapes the LIKE wildcards and drops characters that `.or()` treats as
 * syntax, so a search for "a,b" cannot add filters of its own.
 */
export function searchPattern(input: string): string {
  const cleaned = input.replace(/[,()"\\]/g, " ").replace(/[%_]/g, (match) => `\\${match}`).trim();

  return `%${cleaned}%`;
}
