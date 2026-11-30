import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

export type UserRole = Database["public"]["Enums"]["user_role"];

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isClientAdmin: boolean;
  company: { id: number; name: string } | null;
  /** Text size from Settings -> Appearance. */
  fontSize: string;
  /** Email templates this user switched off. */
  mutedEmails: string[];
  /** Guided tours finished or skipped, by name. */
  completedTours: Record<string, string>;
};

/**
 * The logged-in user with their profile, like Auth::user() in Laravel.
 * Redirects to /login when nobody is logged in or the account is deactivated.
 *
 * Wrapped in React's cache() so calling it from several components in the
 * same request only hits the database once.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const supabase = await createClient();

  // getClaims() verifies the token's signature. Never trust getSession() on
  // the server for this: it reads the cookie without verifying it.
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims.sub;

  if (!userId) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, name, email, role, is_client_admin, is_active, font_size, muted_emails, completed_tours, company:companies(id, name)")
    .eq("id", userId)
    .single();

  if (!profile || !profile.is_active) {
    redirect("/login?error=inactive");
  }

  return {
    id: profile.id,
    name: profile.name,
    email: profile.email,
    role: profile.role,
    isClientAdmin: profile.is_client_admin,
    company: profile.company,
    fontSize: profile.font_size,
    mutedEmails: profile.muted_emails,
    completedTours: (profile.completed_tours ?? {}) as Record<string, string>,
  };
});

/**
 * Like Laravel's `can:admin` middleware. Call it at the top of every admin
 * page AND every admin Server Action: an action is a public endpoint that can
 * be called directly, so hiding the page is not enough.
 */
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await getCurrentUser();

  if (user.role !== "admin") {
    notFound();
  }

  return user;
}

export function isStaff(user: CurrentUser): boolean {
  return user.role === "admin" || user.role === "internal";
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Admin",
  internal: "Internal staff",
  client: "Client",
};
