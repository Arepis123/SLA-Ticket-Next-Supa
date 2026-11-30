"use server";

import { z } from "zod";
import { formValues, invalid, type FormState } from "@/lib/forms";
import { sendPasswordResetEmail } from "@/lib/password-reset";

const schema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")),
});

export async function requestPasswordReset(_previous: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const parsed = schema.safeParse(values);

  if (!parsed.success) {
    return invalid(parsed.error, values);
  }

  const sent = await sendPasswordResetEmail(parsed.data.email);

  if (!sent) {
    return { errors: {}, values, message: "Too many requests. Please wait a minute and try again." };
  }

  // The same answer whether or not the email has an account.
  return { errors: {}, values: { sent: "1" } };
}
