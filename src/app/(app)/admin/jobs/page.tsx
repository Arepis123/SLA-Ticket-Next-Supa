import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { CircleX, Clock, Mail, RefreshCw, Send } from "lucide-react";
import { Callout, ColorBadge as Badge, EmptyRow, Notice, PageHeader, StatCard, TableCard } from "@/components/app-ui";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/tickets";

export const metadata: Metadata = { title: "Scheduled jobs" };

// What public.scheduled_job_status() returns (migrations 9 and 20261022000001).
type JobStatus = {
  jobs: {
    name: string;
    schedule: string;
    active: boolean;
    last_run_at: string | null;
    last_status: string | null;
    last_message: string | null;
    failures_24h: number;
  }[];
  outbox: {
    waiting: number;
    failed: number;
    sent_24h: number;
    oldest_waiting_at: string | null;
    recent: {
      id: number;
      to_email: string;
      template: string;
      created_at: string;
      sent_at: string | null;
      attempts: number;
      last_error: string | null;
    }[];
  };
  sender_last_response: { at: string; status_code: number | null; error: string | null } | null;
  reminders: { slot: string; clients_emailed: number }[];
  email_sender_configured: boolean;
};

const JOBS: Record<string, string> = {
  "sla-check": "Records SLA breaches and at-risk tickets, warns staff, closes old resolved tickets",
  "client-reminders": "Emails clients a digest of tickets waiting on them, at the reminder times",
  "send-emails": "Hands waiting emails to the send-emails Edge Function",
  "clean-job-history": "Deletes job history older than 7 days and sent emails older than 30",
};

const TEMPLATES: Record<string, string> = {
  sla_alert: "SLA alert",
  client_reminder: "Client reminder",
  ticket_created: "New ticket",
  ticket_assigned: "Ticket assigned",
  status_changed: "Status changed",
  new_comment: "Reply / note",
  new_work_log: "Work log entry",
};

/**
 * Minutes the oldest waiting email has waited. Emails normally leave within
 * seconds, so a few minutes means the sender is not working. (A plain
 * function, not inline in the component: React wants rendering free of clock reads.)
 */
function minutesWaiting(oldest: string | null): number {
  return oldest ? (Date.now() - new Date(oldest).getTime()) / 60000 : 0;
}

// "* * * * *" -> "Every minute"; anything else is shown as written.
const describeSchedule = (schedule: string) =>
  schedule === "* * * * *" ? "Every minute" : schedule === "0 3 * * *" ? "Daily at 03:00 UTC" : schedule;

export default async function JobsPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("scheduled_job_status");

  if (error || !data) {
    return <Notice tone="error">Could not load the job status: {error?.message}</Notice>;
  }

  const status = data as unknown as JobStatus;
  const stuck = status.email_sender_configured && minutesWaiting(status.outbox.oldest_waiting_at) > 5;
  const lastAnswer = status.sender_last_response;

  return (
    <>
      <PageHeader
        title="Scheduled jobs"
        description="pg_cron runs these inside the database, so they keep running whether or not anyone has the app open."
        actions={
          <Button variant="outline" asChild>
            <Link href="/admin/jobs">
              <RefreshCw data-icon="inline-start" /> Refresh
            </Link>
          </Button>
        }
      />

      {!status.email_sender_configured && (
        <Callout color="red" icon={CircleX} title="Emails are queued but not sent">
          The database does not know where the send-emails function is. Add functions_url and cron_secret to Vault (README, “Scheduled
          jobs and emails”).
        </Callout>
      )}

      {stuck && (
        <Callout color="red" icon={CircleX} title="Emails are not going out">
          The oldest email has been waiting since {formatDateTime(status.outbox.oldest_waiting_at!)}.
          {lastAnswer?.error && <> The send-emails function last answered: “{lastAnswer.error}”.</>} Locally this usually means
          the Edge Functions container stopped (it does not restart with Docker): run{" "}
          <code className="font-mono">npx supabase stop &amp;&amp; npx supabase start</code>.
        </Callout>
      )}

      <Section title="Jobs">
        <ul className="divide-y">
          {status.jobs.map((job) => (
            <li key={job.name} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm first:pt-0 last:pb-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-medium">{job.name}</span>
                  {!job.active && <Badge>Paused</Badge>}
                  {job.failures_24h > 0 && <Badge color="red">{job.failures_24h} failed in 24h</Badge>}
                </div>
                <div className="text-muted-foreground">{JOBS[job.name] ?? ""}</div>
              </div>
              <div className="flex flex-col items-end gap-1 text-right text-xs text-muted-foreground">
                <div>{describeSchedule(job.schedule)}</div>
                {job.last_run_at ? (
                  <div className="flex items-center gap-1.5">
                    Last run {formatDateTime(job.last_run_at)}
                    {job.last_status === "succeeded" ? <Badge color="green">OK</Badge> : <Badge color="red">{job.last_status}</Badge>}
                  </div>
                ) : (
                  <div>Not run yet</div>
                )}
                {job.last_status === "failed" && job.last_message && <div className="max-w-sm text-destructive">{job.last_message}</div>}
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Emails" plain>
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Waiting to send" value={status.outbox.waiting} icon={Clock} color="sky" />
          <StatCard label="Sent in the last 24h" value={status.outbox.sent_24h} icon={Send} color="green" />
          <StatCard label="Gave up after 5 tries" value={status.outbox.failed} icon={CircleX} color="red" />
        </div>

        <TableCard>
          <TableHeader>
            <TableRow>
              <TableHead>To</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Queued</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {status.outbox.recent.map((email) => (
              <TableRow key={email.id}>
                <TableCell>{email.to_email}</TableCell>
                <TableCell>{TEMPLATES[email.template] ?? email.template}</TableCell>
                <TableCell className="text-muted-foreground">{formatDateTime(email.created_at)}</TableCell>
                <TableCell className="whitespace-normal">
                  {email.sent_at ? (
                    <Badge color="green">Sent</Badge>
                  ) : email.last_error ? (
                    <span title={email.last_error} className="flex flex-wrap items-center gap-2">
                      <Badge color="red">{email.attempts >= 5 ? "Failed" : `Retrying (${email.attempts}/5)`}</Badge>
                      <span className="text-xs text-destructive">{email.last_error}</span>
                    </span>
                  ) : (
                    <Badge>Waiting</Badge>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {!status.outbox.recent.length && (
              <EmptyRow colSpan={4} icon={Mail}>
                No emails yet.
              </EmptyRow>
            )}
          </TableBody>
        </TableCard>
      </Section>

      <Section title="Recent client reminders">
        {status.reminders.length ? (
          <ul className="flex flex-col gap-1 text-sm">
            {status.reminders.map((run) => (
              <li key={run.slot}>
                {formatDateTime(run.slot)}: {run.clients_emailed} {run.clients_emailed === 1 ? "client" : "clients"} emailed
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">None sent yet. They go out at the reminder times on the SLA page, on weekdays.</p>
        )}
      </Section>
    </>
  );
}

/** A titled card. `plain` leaves the card out, for content that brings its own cards. */
function Section({ title, plain = false, children }: { title: string; plain?: boolean; children: ReactNode }) {
  if (plain) {
    return (
      <section className="flex flex-col gap-4">
        <h2 className="text-base font-medium">{title}</h2>
        {children}
      </section>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
