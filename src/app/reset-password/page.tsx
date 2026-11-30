import type { Metadata } from "next";
import { AuthHeader, AuthSimple } from "@/components/auth-layout";
import { getCurrentUser } from "@/lib/auth";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = { title: "Set your password" };

/**
 * Reached from the email link via /auth/confirm, which has already logged the
 * user in. Logged-in users can also open it directly to change their password.
 */
export default async function ResetPasswordPage() {
  const user = await getCurrentUser();

  return (
    <AuthSimple>
      <AuthHeader title="Set your password" description={`For ${user.email}`} />
      <ResetPasswordForm />
    </AuthSimple>
  );
}
