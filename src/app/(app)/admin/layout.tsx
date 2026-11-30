import type { ReactNode } from "react";
import { requireAdmin } from "@/lib/auth";

/**
 * Every page under /admin renders inside this layout, so one check here
 * covers all of them (a non-admin gets a 404).
 *
 * It does NOT cover Server Actions: those are separate endpoints that skip
 * layouts, so each admin action calls requireAdmin() itself as well.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireAdmin();

  return children;
}
