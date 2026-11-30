"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { checkbox, formValues, invalid, requiredText, type FormState } from "@/lib/forms";
import { sendPasswordResetEmail } from "@/lib/password-reset";
import { createAdminClient } from "@/lib/supabase/admin";

// Long enough that "banned" means "until reactivated".
const BANNED_UNTIL_REACTIVATED = "876000h";

const userSchema = z
  .object({
    name: requiredText(255, "name"),
    email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")),
    role: z.enum(["admin", "internal", "client"], { error: "Choose a role." }),
    company_id: z
      .string()
      .optional()
      .transform((value) => (value ? Number(value) : null)),
    is_client_admin: checkbox,
    is_active: checkbox,
    password: z
      .string()
      .optional()
      .transform((value) => value || null)
      .pipe(z.string().min(8, "Use at least 8 characters.").nullable()),
  })
  // Rules that involve more than one field, like Laravel's required_if.
  .superRefine((data, context) => {
    if (data.role === "client" && !data.company_id) {
      context.addIssue({ code: "custom", path: ["company_id"], message: "Clients must belong to a client company." });
    }
  })
  .transform((data) => ({
    ...data,
    // Only clients have a company or can be a client admin.
    company_id: data.role === "client" ? data.company_id : null,
    is_client_admin: data.role === "client" && data.is_client_admin,
  }));

/**
 * Creates a login (Supabase Auth: email and password), then its profile (role
 * and company). The profile is written with the secret key, because users
 * themselves may only change their own name.
 */
export async function createUser(_previous: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const values = formValues(formData);
  const parsed = userSchema.safeParse(values);

  if (!parsed.success) {
    return invalid(parsed.error, values);
  }

  const { name, email, role, company_id, is_client_admin, is_active, password } = parsed.data;
  const sendLink = values.send_reset_link === "on";

  if (!password && !sendLink) {
    return { errors: { password: ["Set a password, or email them a link to set their own."] }, values };
  }

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    // With "email them a link", the account gets a long random password
    // nobody knows; the user replaces it from the email.
    password: password ?? `${crypto.randomUUID()}${crypto.randomUUID()}`,
    // The admin vouches for the address, as in the Laravel app.
    email_confirm: true,
    user_metadata: { name },
    ban_duration: is_active ? "none" : BANNED_UNTIL_REACTIVATED,
  });

  if (error) {
    if (error.code === "email_exists") {
      return { errors: { email: ["This email already has an account."] }, values };
    }
    return { errors: {}, values, message: `Could not create the user: ${error.message}` };
  }

  const { error: profileError } = await admin
    .from("profiles")
    .insert({ id: data.user.id, name, email, role, company_id, is_client_admin, is_active });

  if (profileError) {
    // Undo the login, so there is never an account without a profile.
    await admin.auth.admin.deleteUser(data.user.id);
    return { errors: {}, values, message: `Could not create the user: ${profileError.message}` };
  }

  if (sendLink) {
    const sent = await sendPasswordResetEmail(email);
    redirect(`/admin/users?saved=${sent ? "created-link-sent" : "created-link-failed"}`);
  }

  redirect("/admin/users?saved=created");
}

/** The "Send password reset link" button on a user's page. */
export async function sendUserResetLink(id: string) {
  await requireAdmin();

  const admin = createAdminClient();
  const { data: user } = await admin.from("profiles").select("email").eq("id", id).single();

  const sent = user ? await sendPasswordResetEmail(user.email) : false;

  redirect(`/admin/users/${id}?link=${sent ? "sent" : "failed"}`);
}

export async function updateUser(id: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const currentUser = await requireAdmin();

  const values = formValues(formData);
  const parsed = userSchema.safeParse(values);

  if (!parsed.success) {
    return invalid(parsed.error, values);
  }

  const { name, email, company_id, is_client_admin, password } = parsed.data;
  let { role, is_active } = parsed.data;

  // An admin cannot lock themselves out: their own role and status are kept.
  if (id === currentUser.id) {
    role = "admin";
    is_active = true;
  }

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(id, {
    email,
    email_confirm: true,
    ...(password ? { password } : {}),
    user_metadata: { name },
    // A banned user cannot log in or refresh their session.
    ban_duration: is_active ? "none" : BANNED_UNTIL_REACTIVATED,
  });

  if (error) {
    if (error.code === "email_exists") {
      return { errors: { email: ["This email already has an account."] }, values };
    }
    return { errors: {}, values, message: `Could not save: ${error.message}` };
  }

  // The secret key bypasses RLS and the column rules, so this can change the
  // role. is_active = false also cuts off data access straight away, even
  // before their current session token expires.
  const { error: profileError } = await admin
    .from("profiles")
    .update({ name, email, role, company_id, is_client_admin, is_active })
    .eq("id", id);

  if (profileError) {
    return { errors: {}, values, message: `Could not save: ${profileError.message}` };
  }

  redirect("/admin/users?saved=updated");
}

/** The Activate / Deactivate button in the users list. */
export async function setUserActive(id: string, active: boolean) {
  const currentUser = await requireAdmin();

  if (id === currentUser.id) {
    redirect("/admin/users");
  }

  const admin = createAdminClient();
  await admin.auth.admin.updateUserById(id, { ban_duration: active ? "none" : BANNED_UNTIL_REACTIVATED });
  await admin.from("profiles").update({ is_active: active }).eq("id", id);

  redirect(`/admin/users?saved=${active ? "activated" : "deactivated"}`);
}
