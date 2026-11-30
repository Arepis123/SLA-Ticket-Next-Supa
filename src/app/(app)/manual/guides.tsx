import Link from "next/link";
import { CircleAlert, Clock, Info, MousePointerClick, Play } from "lucide-react";
import { Callout, ColorBadge } from "@/components/app-ui";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { CurrentUser } from "@/lib/auth";
import { EmailSettings, Heading, Section, Sections, Settings, SlaStates, SlaTargets, Statuses, Steps, type ManualData } from "./manual-parts";

/*
 * The three guides of the User Manual, written like the Laravel ones but
 * describing this version of the app.
 */

const year = new Date().getFullYear();

export function ClientGuide({ user, data }: { user: CurrentUser; data: ManualData }) {
  const ticketsLabel = user.isClientAdmin ? "Company Tickets" : "My Tickets";
  const { auto_close_days: autoClose, reminder_times: reminders } = data.settings;

  return (
    <>
      {user.role === "client" && (
        <Callout
          icon={MousePointerClick}
          title="Short on time?"
          actions={
            <>
              <Button size="sm" variant="outline" asChild>
                <Link href="/dashboard?tour=1">
                  <Play data-icon="inline-start" /> Dashboard tour
                </Link>
              </Button>
              <Button size="sm" variant="outline" asChild>
                <Link href="/tickets?tour=1">
                  <Play data-icon="inline-start" /> {ticketsLabel} tour
                </Link>
              </Button>
              <Button size="sm" variant="outline" asChild>
                <Link href="/tickets/new?tour=1">
                  <Play data-icon="inline-start" /> Report a Bug tour
                </Link>
              </Button>
            </>
          }
        >
          Take a one-minute tour instead. Each one points out the main parts of a page, one by one.
        </Callout>
      )}

      <Sections>
        <Section title="1. Signing in and your account" open>
          <p>Your account is created for you by the administrator. There is no public sign-up.</p>
          <Settings>
            <li>Sign in with the email and password you were given, or use the link emailed to you to set your own password.</li>
            <li>Forgot your password? Click “Forgot your password?” on the sign-in page to get a reset link by email.</li>
          </Settings>
        </Section>

        <Section title="2. Your dashboard">
          <p>The dashboard is the first page after you sign in. It shows:</p>
          <Steps bullets>
            <li>An orange notice when the support team is waiting for your reply.</li>
            <li>A green notice when a fix is ready for you to check.</li>
            <li>Counts of your open tickets, tickets waiting for your reply, and tickets fixed in the last 30 days.</li>
            <li>Your most recently updated tickets. Click a ticket title to open it.</li>
            <li>
              Client admins only: “Tickets opened — last 12 weeks”, a calendar with one square per day for your whole company. Columns are weeks (numbered as in the
              calendar, for example W45) and rows are days of the week. The lightest square means no tickets, and the darker shades mean 1, 2, and 3 or more tickets. The
              square with a dot is today. Point at a square to see the date and the exact count.
            </li>
          </Steps>
        </Section>

        <Section title="3. Reporting a bug">
          <Steps>
            <li>Click “Report a Bug” in the sidebar.</li>
            <li>Choose which system has the problem. You only see the systems built for your company.</li>
            <li>Write a short summary, for example “Invoice PDF shows the wrong total”.</li>
            <li>Pick the type of issue and the environment (Production is the live system your staff use every day).</li>
            <li>Choose how severe it is. This sets how quickly the team must respond and fix it (see the table below).</li>
            <li>Describe what happened and what you expected instead. Include any error message you saw.</li>
            <li>Optional but very helpful: list the steps to reproduce the problem, and attach screenshots or files (up to 5 files, 10 MB each).</li>
            <li>Click “Submit ticket”. You get a reference number such as TKT-{year}-00012.</li>
          </Steps>
          <Heading>Choosing the right severity</Heading>
          <SlaTargets data={data} />
          <p>Please choose honestly. The support team may adjust the priority after reviewing your report.</p>
          <p>
            You can report a bug at any time. For a severity counted in office hours, a report sent at night, at the weekend or on a public holiday starts counting when
            our office next opens.
          </p>
        </Section>

        <Section title="4. Following your tickets">
          <p>
            “My Tickets” lists the tickets you reported. If you are your company’s client admin, the page is called “Company Tickets” and lists every ticket reported by
            anyone in your company, with the reporter’s name.
          </p>
          <p>
            Use the search box and the lists above the table to narrow it down by status, severity, system and SLA state, or choose the order. To see tickets submitted in
            a date range, fill in “Submitted from” and “to” (both days included) and click Apply. “Clear filters” removes them all. To keep a set of filters, click “Save
            view” and give it a name; it then appears as a button above the filters.
          </p>
          <p>
            If someone else already reported the same problem, our team may merge your ticket into theirs. You will get an email, your ticket closes with a link to the
            one we are working on, and that ticket appears in your list too. You will receive its updates and can reply on it.
          </p>
          <Heading>Ticket statuses</Heading>
          <Statuses />
          <Heading>The Target / SLA badge</Heading>
          <p>Every ticket has a deadline based on its severity. The badge tells you whether we are meeting it.</p>
          <SlaStates data={data} />
        </Section>

        <Section title="5. Replying and adding files">
          <Steps>
            <li>Open the ticket and scroll to the reply box under the Activity timeline.</li>
            <li>Type your message. To attach files, drop them on “Attach files” or click it to browse.</li>
            <li>Click “Send reply”.</li>
          </Steps>
          <p>The Activity timeline shows every reply and status change in order, so you can always see what has happened so far.</p>
        </Section>

        <Section title="6. Seeing what the team has done">
          <p>An open ticket has two tabs:</p>
          <Steps bullets>
            <li>
              <strong>Activity</strong> — the conversation. Every reply and status change, in order. This is the tab you start on.
            </li>
            <li>
              <strong>Work Log</strong> — the record the support team keeps of what they investigated and fixed, sometimes with screenshots or files attached.
            </li>
          </Steps>
          <p>
            A red “new” number on the Work Log tab means the team has added entries you have not read yet. Click the tab to read them and the number disappears. You are
            emailed about new entries as well.
          </p>
          <p>Only the support team can write in the work log. Reload the page to see replies and entries added while you had it open.</p>
        </Section>

        <Section title="7. When the team needs more information">
          <p>If the team cannot continue without your input, the ticket changes to “Pending Client” and you receive an email.</p>
          <Steps bullets>
            <li>The deadline clock is paused while the ticket waits for you, so the fix may take longer the later you reply.</li>
            <li>Open the ticket and reply with the requested information.</li>
            <li>As soon as you reply, the ticket goes back to the team automatically and the clock starts again.</li>
          </Steps>
        </Section>

        <Section title="8. Confirming a fix, or reopening">
          <p>When the team marks a ticket as “Resolved” you receive an email and a green box appears at the top of the ticket. Please test the fix, then:</p>
          <Steps bullets>
            <li>
              <strong>It works:</strong> click “Confirm fix”. The ticket is closed.
            </li>
            <li>
              <strong>It is still broken:</strong> write what is still wrong in the box, then click “Still not fixed”. The ticket is reopened and the team is notified.
            </li>
          </Steps>
          {autoClose > 0 && (
            <Callout icon={Clock}>
              If you do nothing for {autoClose === 1 ? "1 day" : `${autoClose} days`}, the ticket is closed automatically.
            </Callout>
          )}
          <p>A closed ticket cannot be replied to. If the problem comes back later, please report a new bug and mention the old reference number.</p>
        </Section>

        <Section title="9. Emails">
          <Heading>Emails you will receive</Heading>
          <Steps bullets>
            <li>When the status of your ticket changes (for example to In Progress, Pending Client or Resolved).</li>
            <li>When the support team replies to your ticket.</li>
            <li>When the support team adds a work log entry to a ticket you reported.</li>
            <li>When your ticket is merged into another report of the same problem. After that, you receive the emails above for that ticket instead.</li>
          </Steps>
          <p>Each email has a button that takes you straight to the ticket.</p>
          {reminders.length > 0 && (
            <>
              <Heading>Daily reminders</Heading>
              <p>At {joinTimes(reminders)} each day, if any of your tickets are waiting on you, you receive one summary email listing them:</p>
              <Steps bullets>
                <li>Tickets in “Pending Client”, where the team needs your reply to continue.</li>
                <li>Tickets in “Resolved”, where the team is waiting for you to confirm the fix or reopen it.</li>
              </Steps>
              <p>
                A ticket is included at most once a day. Client admins receive one summary for the whole company. Once you reply, or confirm or reopen the fix, the
                reminders for that ticket stop.
              </p>
            </>
          )}
          <EmailSettings />
        </Section>
      </Sections>
    </>
  );
}

export function InternalGuide({ data }: { data: ManualData }) {
  return (
    <Sections>
      <Section title="1. Your role" open>
        <p>
          As a member of the support team you can see and work on tickets from every client. You cannot open the Administration pages (Clients, Systems, Users,
          Reports, SLA Settings, Scheduled Jobs); those are for administrators only.
        </p>
        <Settings />
      </Section>

      <Section title="2. Reading the SLA dashboard">
        <Steps bullets>
          <li>
            <strong>Open tickets</strong> — everything not yet resolved, with how many have no assignee.
          </li>
          <li>
            <strong>SLA breached</strong> — open tickets that have missed a deadline. Deal with these first.
          </li>
          <li>
            <strong>At risk</strong> — open tickets that have used {data.settings.at_risk_threshold}% or more of their time.
          </li>
          <li>
            <strong>SLA compliance (30d)</strong> — the share of tickets resolved in the last 30 days that were fixed on time.
          </li>
          <li>
            <strong>Needs attention</strong> — the open tickets closest to (or furthest past) their deadline.
          </li>
          <li>
            <strong>Tickets opened — last 12 weeks</strong> — a calendar with one square per day. Columns are calendar weeks (W45 and so on) and rows are days of the
            week. The lightest square means no tickets, and the darker shades mean 1, 2, and 3 or more. The square with a dot is today. Point at a square to see the date
            and the exact count.
          </li>
        </Steps>
        <p>Click any number to open the matching ticket list. Merged duplicates are not counted in SLA compliance, so one issue only counts once.</p>
      </Section>

      <Section title="3. Finding tickets">
        <p>The search box and the filter lists sit above the ticket table. Useful filters:</p>
        <Steps bullets>
          <li>Assignee → “Assigned to me” for your own queue, or “Unassigned” to find tickets nobody has picked up.</li>
          <li>Status → “All unresolved” to hide finished tickets.</li>
          <li>SLA → “Breached” or “At risk” to see what is urgent.</li>
          <li>Client → one company’s tickets; the System list then only offers that client’s systems.</li>
          <li>Submitted from / to → tickets reported in that range, both days included. Click Apply after picking the dates.</li>
          <li>Sort → “Deadline soonest” to work through tickets in order of their deadline.</li>
          <li>
            Saved views → set up the filters you use often, click “Save view” and give it a name. Your views appear as buttons above the filters; click one to apply it,
            or its × to delete it. Views are private to you, and you can keep up to 20.
          </li>
        </Steps>
      </Section>

      <Section title="4. Working on a ticket">
        <Steps>
          <li>
            Open the ticket. If it is not yours yet, click “Assign to me” at the top right. If another ticket already covers the same issue, merge it instead (see
            “Duplicate reports” below).
          </li>
          <li>Read the description, steps to reproduce and attachments.</li>
          <li>
            Use the Manage panel on the right to change Status, Priority or Assignee, or to correct the System or Type if the client picked the wrong one. Click “Save
            changes” to apply them; each change is recorded in the timeline.
          </li>
          <li>Keep the client informed with replies as you make progress.</li>
          <li>When the fix is delivered, set the status to “Resolved”. The client is asked to confirm.</li>
        </Steps>
        <Heading>Fix type</Heading>
        <p>When you set a ticket to Resolved or Closed, a “Fix type” list appears. Choose how the ticket was dealt with:</p>
        <Steps bullets>
          <li>
            <strong>Code change</strong> — the fix changed application code and needs a deployment.
          </li>
          <li>
            <strong>Data fix</strong> — only data in the database was corrected; no code was changed.
          </li>
          <li>
            <strong>Not related</strong> — closed without a fix: out of scope, not a system issue, or no work was needed. Only offered when closing.
          </li>
        </Steps>
        <p>Closing a ticket that was already resolved keeps its fix type. Reopening it clears the fix type again. The fix type shows under Details and in the timeline.</p>
        <Heading>Statuses and what they do to the clock</Heading>
        <Statuses />
        <p>“Reopened” is set by the client when they reject a fix. You cannot choose it yourself.</p>
      </Section>

      <Section title="5. Replies and internal notes">
        <Steps bullets>
          <li>
            <strong>Reply</strong> — visible to the client, who is also emailed.
          </li>
          <li>
            <strong>Internal note</strong> — switch on “Internal note” before sending. Only the support team can see it, shown with an amber background. Use it for
            root-cause notes and handovers.
          </li>
          <li>
            <strong>Reply and change status together</strong> — use the “Keep status” list in the reply box, for example to ask a question and set “Pending Client” in
            one step. Choosing Resolved or Closed there asks for the fix type too.
          </li>
        </Steps>
        <p>Files attached to an internal note are hidden from the client too.</p>
        <p>
          You can delete your own replies and notes with the bin icon next to them, together with their attachments. A client may already have been emailed a copy of a
          deleted reply, so correct a mistake with a follow-up reply where you can.
        </p>
      </Section>

      <Section title="6. The work log">
        <p>Every ticket has a “Work Log” tab next to “Activity”. Use it to record what you actually did: what you investigated, what you found, and what you changed.</p>
        <Steps bullets>
          <li>Only the support team can write entries, but the client can read all of them. Anything you do not want the client to see belongs in an internal note instead.</li>
          <li>The editor handles headings, bold, italic, lists, quotes and links. You can attach up to 5 files of 10 MB each, such as screenshots of the fix.</li>
          <li>The person who reported the ticket is emailed each time you add an entry.</li>
          <li>Entries cannot be edited. You can delete an entry you wrote yourself, with its attachments, but only do this for a genuine mistake.</li>
          <li>A red “new” number on the tab counts entries by colleagues that you have not opened the tab to read yet.</li>
        </Steps>
        <p>In short: the work log is the technical record of the fix, replies are for talking to the client, and internal notes are for anything private to the team.</p>
      </Section>

      <Section title="7. How the SLA clock works">
        <p>
          Each priority has two targets, counted from the moment the ticket is opened. Depending on the priority, the clock runs 24/7 or only during office hours; the
          ticket’s SLA panel says so when it is the latter.
        </p>
        <SlaTargets data={data} />
        <Steps bullets>
          <li>
            <strong>First response</strong> — is recorded when a team member sends a reply to the client or changes the status. An internal note does not count.
          </li>
          <li>
            <strong>Pausing</strong> — the clock stops while a ticket is Pending Client, Resolved or Closed. When work resumes, the deadlines move back by the time it was
            paused.
          </li>
          <li>
            <strong>Outside office hours</strong> — on an office-hours priority, nights, weekends and holidays do not use up any time.
          </li>
          <li>
            <strong>Changing priority</strong> — recalculates the deadlines from the original opening time using the new priority’s targets. A first-response deadline
            that was already missed stays as it was, so the breach and its deadline always agree.
          </li>
          <li>
            <strong>Checks</strong> — the system re-checks every minute and emails the assignee and the administrators when a ticket becomes at risk or breaches.
          </li>
        </Steps>
        <Heading>Duplicate reports</Heading>
        <Steps bullets>
          <li>When several people report the same issue, keep one ticket and open each duplicate. In its “Duplicate?” panel, pick the original and click “Merge into this ticket”.</li>
          <li>
            The duplicate closes (fix type “Not related”) and its SLA clock stops. Its reporter is emailed and from then on receives the original ticket’s status
            changes, replies and work log entries, and can open it.
          </li>
          <li>Only tickets of the same client can be merged, and not into a closed ticket. If the original was itself merged, you are pointed to the ticket it was merged into.</li>
          <li>While merged, the duplicate’s status, priority, assignee, system and type are frozen; work on the original instead. The original lists its merged duplicates in the sidebar.</li>
          <li>Merged duplicates are left out of SLA compliance and Reports, so one issue is counted once.</li>
          <li>Merged by mistake? Open the duplicate and click “Unmerge”. It reopens and its clock resumes.</li>
        </Steps>
        <Heading>SLA badges</Heading>
        <SlaStates data={data} />
      </Section>

      <Section title="8. Who opens tickets">
        <p>
          Only clients can report a bug, so every ticket comes from the client’s own account. If a client contacts you by phone or email instead, ask them to sign in and
          use “Report a Bug”. This keeps the report, the deadline and the conversation in one place.
        </p>
      </Section>

      <Section title="9. Emails">
        <Heading>Emails you will receive</Heading>
        <Steps bullets>
          <li>When a ticket is assigned to you.</li>
          <li>When a client replies to, confirms or reopens a ticket assigned to you.</li>
          <li>When a colleague adds an internal note to a ticket assigned to you.</li>
          <li>When a ticket assigned to you becomes at risk or breaches its SLA.</li>
        </Steps>
        <p>You are never notified about your own changes, only about what other people do.</p>
        <EmailSettings />
      </Section>
    </Sections>
  );
}

export function AdminGuide({ data }: { data: ManualData }) {
  const { settings } = data;

  return (
    <>
      <Callout icon={Info}>
        Administrators can do everything in the Support team guide as well. This guide covers the extra Administration pages. Admins also see “seen by” on every timeline
        and work log entry: click the eye icon to see who has had the entry on screen, when, and the ticket’s status at the time.
      </Callout>

      <Sections>
        <Section title="1. Setting up a new client" open>
          <p>Do these in order, because each step depends on the one before:</p>
          <Steps>
            <li>
              <strong>Clients</strong> — add the company.
            </li>
            <li>
              <strong>Systems</strong> — add each system you built for that company.
            </li>
            <li>
              <strong>Users</strong> — create a Client account for each person at the company who will report bugs.
            </li>
          </Steps>
          <p>
            A client user can only report bugs against their own company’s systems, and only sees the tickets they reported (plus any ticket one of theirs was merged
            into) unless you make them a client admin.
          </p>
        </Section>

        <Section title="2. Clients and systems">
          <Steps bullets>
            <li>Add a client with its name and contact details, then its systems. Code and URL are optional for a system.</li>
            <li>Switch a client or system to Inactive to stop new tickets: it disappears from the bug report form. Existing tickets are kept.</li>
            <li>A client or system with tickets cannot be deleted; deactivate it instead.</li>
            <li>Staff can move a ticket to another active system of the same client from the ticket’s Manage panel.</li>
          </Steps>
        </Section>

        <Section title="3. Users and roles">
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Role</TableHead>
                  <TableHead>Who it is for</TableHead>
                  <TableHead>What they can do</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell>
                    <ColorBadge color="red">Admin</ColorBadge>
                  </TableCell>
                  <TableCell className="whitespace-normal">You, the system owner</TableCell>
                  <TableCell className="whitespace-normal">Everything, including the Administration pages.</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>
                    <ColorBadge color="sky">Internal staff</ColorBadge>
                  </TableCell>
                  <TableCell className="whitespace-normal">Your developers and support staff</TableCell>
                  <TableCell className="whitespace-normal">See and work on all tickets from all clients. No Administration pages.</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell>
                    <ColorBadge>Client</ColorBadge>
                  </TableCell>
                  <TableCell className="whitespace-normal">People at a client company</TableCell>
                  <TableCell className="whitespace-normal">
                    Report bugs and follow the tickets they reported. A client admin sees and can reply to every ticket of their company. Cannot see internal notes.
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
          <Steps bullets>
            <li>A Client user must be linked to a client company. Switch on “Client admin” for the person who should see every ticket of that company.</li>
            <li>Either type a password for them, or tick “Email the user a link to set their own password”. You can also send a reset link later.</li>
            <li>Deactivating a user blocks sign-in. Their tickets and replies are kept.</li>
          </Steps>
        </Section>

        <Section title="4. SLA Settings">
          <p>SLA Settings sets, for each priority, how long the team has to send a first response and to resolve the ticket. Current values:</p>
          <SlaTargets data={data} />
          <Steps bullets>
            <li>The resolution target must be at least as long as the response target.</li>
            <li>
              Changing a target, the office hours or the holidays moves the deadlines of open tickets that have not breached yet. A first-response deadline that was
              already missed keeps its date.
            </li>
            <li>Each priority’s clock is either 24/7 or office hours. An office-hours clock only runs during the opening hours set on the same page, and never on holidays.</li>
            <li>Either clock pauses while a ticket is Pending Client, Resolved or Closed.</li>
            <li>Under General: the at-risk threshold, how many days before an unconfirmed resolved ticket closes itself, the timezone, and the client reminder times.</li>
          </Steps>
        </Section>

        <Section title="5. Monitoring and alerts">
          <p>Every administrator is emailed when:</p>
          <Steps bullets>
            <li>A client submits a new ticket.</li>
            <li>A client replies to, confirms or reopens any ticket.</li>
            <li>Any ticket becomes at risk ({settings.at_risk_threshold}% of its time used) or breaches its first-response or resolution target.</li>
          </Steps>
          <p>
            Each administrator can turn any of these emails off for themselves under Settings → Notifications, and so can every other user for the emails they receive.
            Make sure at least one administrator keeps “New tickets” and “SLA alerts” on, or nobody will be emailed about them.
          </p>
          <p>Each ticket’s Activity timeline keeps a permanent record of every status, priority, assignee, system and type change, every merge, and every SLA event.</p>
        </Section>

        <Section title="6. Reports">
          <Steps bullets>
            <li>Pick a date range (or a preset), and optionally one client or system.</li>
            <li>The cards show tickets opened, resolved and breached, SLA compliance, and average first-response and resolution times.</li>
            <li>The breakdown tabs split the same figures by client, system, priority, assignee and category.</li>
            <li>Export downloads the chosen filters as a PDF report or as a CSV with one row per ticket.</li>
          </Steps>
          <p>A ticket counts in the period it was opened in, even if it was resolved later. Duplicates merged into another ticket are left out.</p>
        </Section>

        <Section title="7. Keeping the system running">
          <p>Four jobs run inside the database every minute (pg_cron). The Scheduled Jobs page shows when each last ran and whether emails are going out.</p>
          <Steps bullets>
            <li>
              <strong>SLA check</strong> — flags at-risk and breached tickets, and auto-closes resolved ones.
            </li>
            <li>
              <strong>Client reminders</strong> — at {settings.reminder_times.length ? joinTimes(settings.reminder_times) : "the reminder times (currently off)"}, emails
              each client a summary of their tickets waiting on them.
            </li>
            <li>
              <strong>Send emails</strong> — wakes the send-emails Edge Function, which delivers everything queued in the email outbox.
            </li>
            <li>
              <strong>Clean job history</strong> — keeps the job log small.
            </li>
          </Steps>
          <Callout color="amber" icon={CircleAlert}>
            If emails stop arriving, check the Scheduled Jobs page first: it says when emails are queued but not sent.
          </Callout>
          <p>
            Current settings: at risk at {settings.at_risk_threshold}%, auto-close after {settings.auto_close_days || "never"}
            {settings.auto_close_days ? " days" : ""}, timezone {settings.timezone}.
          </p>
        </Section>
      </Sections>
    </>
  );
}

/** "08:00 and 14:00" from ["08:00:00", "14:00:00"]. */
function joinTimes(times: string[]): string {
  const short = times.map((time) => time.slice(0, 5));
  return short.length > 1 ? `${short.slice(0, -1).join(", ")} and ${short.at(-1)}` : short[0];
}
