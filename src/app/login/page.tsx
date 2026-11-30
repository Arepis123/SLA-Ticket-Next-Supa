import type { Metadata } from "next";
import { AuthHeader, AuthSplit } from "@/components/auth-layout";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

const NOTICES: Record<string, string> = {
  inactive: "Your account has been deactivated. Contact your administrator.",
  link: "That link is invalid or has expired. Ask for a new one below.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  const notice = typeof error === "string" ? (NOTICES[error] ?? null) : null;

  return (
    <AuthSplit>
      <AuthHeader title="Log in to your account" description="Enter your email and password below to log in" />
      <LoginForm notice={notice} />
      <p className="text-center text-sm text-muted-foreground">Need an account? Contact your system administrator.</p>
    </AuthSplit>
  );
}
