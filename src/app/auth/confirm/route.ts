import { type EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * The link in the password reset email lands here. A route.ts file is a
 * Route Handler: plain code answering a request, with no page, like a
 * Laravel controller returning a redirect.
 *
 * verifyOtp checks the one-time token_hash and, if it is valid, logs the user
 * in (sets the auth cookies). Then they are sent on to choose a password.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = searchParams.get("next") ?? "/dashboard";

  if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });

    // Only follow paths inside this app, so the link cannot be used to bounce
    // someone to another site ("//evil.test" is a different site too).
    if (!error && next.startsWith("/") && !next.startsWith("//")) {
      redirect(next);
    }
  }

  redirect("/login?error=link");
}
