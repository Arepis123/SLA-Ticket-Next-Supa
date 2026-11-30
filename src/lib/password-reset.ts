import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Emails a "set your password" link (the template is in
 * supabase/templates/recovery.html). Used by "Forgot password?" and by the
 * admin's "Send password reset link".
 *
 * Uses a plain client with no cookies rather than the logged-in one, so an
 * admin sending a link for someone else does not mix it into their own session.
 *
 * Returns false only when Supabase refused to send (usually: too many emails
 * in a short time). An unknown email still returns true; Supabase silently
 * sends nothing, so the form never reveals which emails have accounts.
 */
export async function sendPasswordResetEmail(email: string): Promise<boolean> {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { error } = await supabase.auth.resetPasswordForEmail(email);

  return !error;
}
