import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Trash2 } from "lucide-react";
import { PageHeader } from "@/components/app-ui";
import { ConfirmButton } from "@/components/submit-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isoDateDaysAgo } from "@/lib/sla";
import { createClient } from "@/lib/supabase/server";
import { deleteHoliday } from "./actions";
import { HolidayForm, OfficeHoursForm, SettingsForm, TargetsForm } from "./sla-forms";

export const metadata: Metadata = { title: "SLA settings" };

export default async function SlaSettingsPage() {
  const supabase = await createClient();

  const [{ data: policies }, { data: settings }, { data: hours }, { data: holidays }] = await Promise.all([
    supabase.from("sla_policies").select("priority, response_minutes, resolution_minutes, business_hours"),
    supabase.from("sla_settings").select("timezone, at_risk_threshold, auto_close_days, reminder_times").single(),
    supabase.from("business_hours").select("weekday, opens_at, closes_at").order("weekday"),
    // Upcoming and recent holidays; old ones no longer matter to any deadline.
    supabase
      .from("holidays")
      .select("date, name")
      .gte("date", isoDateDaysAgo(90))
      .order("date"),
  ]);

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <PageHeader
        title="SLA Settings"
        description="Targets per priority, in hours. Each priority's clock runs either 24/7 or only during office hours, and always pauses while a ticket is waiting on the client, resolved or closed."
      />

      <Section title="SLA policies" description="Changing a target moves the deadlines of open tickets that have not breached yet." flush>
        <TargetsForm policies={policies ?? []} hasOfficeHours={Boolean(hours?.length)} />
      </Section>

      <Section title="Office hours" description="Used by priorities whose clock runs in office hours only.">
        <OfficeHoursForm hours={hours ?? []} />
      </Section>

      <Section title="Holidays" description="Closed all day. The SLA clock does not run for priorities that use office hours.">
        <div className="flex flex-col gap-6">
          <HolidayForm />
          {holidays?.length ? (
            <ul className="divide-y rounded-lg border">
              {holidays.map((holiday) => (
                <li key={holiday.date} className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
                  <span>
                    <span className="font-medium">{holiday.name}</span>{" "}
                    <span className="text-muted-foreground">
                      {new Date(`${holiday.date}T00:00:00`).toLocaleDateString("en-MY", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
                    </span>
                  </span>
                  <form action={deleteHoliday.bind(null, holiday.date)}>
                    <ConfirmButton
                      variant="ghost"
                      size="icon-sm"
                      title={`Remove ${holiday.name}?`}
                      message="Deadlines are worked out again without this holiday."
                      confirmText="Remove"
                      aria-label={`Remove ${holiday.name}`}
                    >
                      <Trash2 />
                    </ConfirmButton>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No holidays added.</p>
          )}
        </div>
      </Section>

      <Section title="General">
        {settings && <SettingsForm settings={settings} />}
      </Section>
    </div>
  );
}

function Section({ title, description, flush = false, children }: { title: string; description?: string; flush?: boolean; children: ReactNode }) {
  return (
    <Card className={flush ? "pb-0" : undefined}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className={flush ? "px-0" : undefined}>{children}</CardContent>
    </Card>
  );
}
