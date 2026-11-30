"use server";

import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const TOURS = ["dashboard", "tickets", "report-bug"];

/**
 * The user finished or skipped a guided tour, so it is not offered again.
 * complete_tour() only writes the caller's own profile and keeps the first date.
 */
export async function completeTour(tour: string) {
  await getCurrentUser();

  if (TOURS.includes(tour)) {
    const supabase = await createClient();
    await supabase.rpc("complete_tour", { p_tour: tour });
  }
}
