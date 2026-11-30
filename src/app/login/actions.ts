"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { error: string | null; email: string };

/**
 * A Server Action: runs on the server when the login form is submitted, like
 * a Laravel controller method. The first argument is the previous state
 * because the form uses React's useActionState.
 */
export async function login(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Enter your email and password.", email };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    // Same message for a wrong email or a wrong password, so the form does
    // not reveal which emails have accounts.
    return { error: "These credentials do not match our records.", email };
  }

  // redirect() works by throwing, so it must stay outside any try/catch.
  redirect("/dashboard");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
