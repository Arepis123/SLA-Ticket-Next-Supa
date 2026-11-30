import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

/**
 * Supabase client with the secret key. It bypasses Row Level Security and can
 * manage logins (auth.admin.*), so:
 *
 * - only use it in server code, after checking the caller is an admin
 *   (requireAdmin() in src/lib/auth.ts);
 * - never import it into a "use client" file ("server-only" above turns that
 *   mistake into a build error).
 */
export function createAdminClient() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}
