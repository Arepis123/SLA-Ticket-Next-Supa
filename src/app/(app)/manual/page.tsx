import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, UsersRound, Wrench, type LucideIcon } from "lucide-react";
import { PageHeader } from "@/components/app-ui";
import { APP_NAME } from "@/components/app-logo";
import { getCurrentUser, type UserRole } from "@/lib/auth";
import { param } from "@/lib/params";
import { WEEKDAYS } from "@/lib/sla";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { AdminGuide, ClientGuide, InternalGuide } from "./guides";
import type { ManualData } from "./manual-parts";

export const metadata: Metadata = { title: "User Manual" };

const GUIDES: Record<UserRole, { label: string; icon: LucideIcon }> = {
  admin: { label: "Administrator guide", icon: ShieldCheck },
  internal: { label: "Support team guide", icon: Wrench },
  client: { label: "Client guide", icon: UsersRound },
};

/** Guides this role may read, its own first. Each role also sees the guides of the roles below it. */
const AVAILABLE: Record<UserRole, UserRole[]> = {
  admin: ["admin", "internal", "client"],
  internal: ["internal", "client"],
  client: ["client"],
};

/** "Monday–Friday 09:00–18:00", grouping days that share the same hours. */
function describeHours(rows: { weekday: number; opens_at: string; closes_at: string }[]): string {
  const groups: { from: number; to: number; hours: string }[] = [];
  for (const row of [...rows].sort((a, b) => a.weekday - b.weekday)) {
    const hours = `${row.opens_at.slice(0, 5)}–${row.closes_at.slice(0, 5)}`;
    const last = groups.at(-1);
    if (last && last.to === row.weekday - 1 && last.hours === hours) last.to = row.weekday;
    else groups.push({ from: row.weekday, to: row.weekday, hours });
  }
  return groups
    .map((group) => `${WEEKDAYS[group.from - 1]}${group.to > group.from ? `–${WEEKDAYS[group.to - 1]}` : ""} ${group.hours}`)
    .join(", ");
}

export default async function ManualPage({ searchParams }: PageProps<"/manual">) {
  const user = await getCurrentUser();
  const guides = AVAILABLE[user.role];
  const requested = param((await searchParams).guide) as UserRole;
  const guide = guides.includes(requested) ? requested : guides[0];

  // Live values for the tables, so the manual never disagrees with the settings.
  const supabase = await createClient();
  const [{ data: policies }, { data: hours }, { data: settings }] = await Promise.all([
    supabase.from("sla_policies").select("priority, response_minutes, resolution_minutes, business_hours"),
    supabase.from("business_hours").select("weekday, opens_at, closes_at"),
    supabase.from("sla_settings").select("timezone, at_risk_threshold, auto_close_days, reminder_times").single(),
  ]);

  const data: ManualData = {
    policies: policies ?? [],
    officeHours: describeHours(hours ?? []),
    usesOfficeHours: Boolean(hours?.length),
    settings: settings ?? { timezone: "Asia/Kuala_Lumpur", at_risk_threshold: 75, auto_close_days: 7, reminder_times: [] },
  };

  const Icon = GUIDES[guide].icon;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader
        title="User Manual"
        description={`How to use ${APP_NAME}, step by step.${guides.length > 1 ? " Use the tabs to switch between the guides available to your role." : ""}`}
      />

      {guides.length > 1 ? (
        <nav className="flex gap-4 overflow-x-auto border-b" aria-label="Guides">
          {guides.map((role) => {
            const TabIcon = GUIDES[role].icon;
            return (
              <Link
                key={role}
                href={`/manual?guide=${role}`}
                scroll={false}
                aria-current={role === guide ? "page" : undefined}
                className={cn(
                  "-mb-px flex shrink-0 items-center gap-2 border-b-2 px-1 pb-2.5 text-sm font-medium transition-colors",
                  role === guide ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                <TabIcon className="size-4" /> {GUIDES[role].label}
              </Link>
            );
          })}
        </nav>
      ) : (
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Icon className="size-5" /> {GUIDES[guide].label}
        </h2>
      )}

      {guide === "admin" ? <AdminGuide data={data} /> : guide === "internal" ? <InternalGuide data={data} /> : <ClientGuide user={user} data={data} />}
    </div>
  );
}
