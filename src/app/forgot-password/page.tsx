import type { Metadata } from "next";
import { AuthHeader, AuthSimple } from "@/components/auth-layout";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <AuthSimple>
      <AuthHeader title="Forgot password" description="Enter your email to receive a password reset link" />
      <ForgotPasswordForm />
    </AuthSimple>
  );
}
