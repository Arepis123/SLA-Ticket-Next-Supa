# CLAUDE.md

Guidance for Claude Code when working in this repository.

@AGENTS.md

## What this is

A multi-company SLA helpdesk: clients report problems with their systems, staff
answer them, and every ticket runs against a first-response and resolution
deadline. It is a rebuild of a Laravel 13 + Livewire app in **Next.js 16 (App
Router, React 19, TypeScript)** and **Supabase** (Postgres, Auth, Storage, Edge
Functions, pg_cron), styled with Tailwind CSS 4 and shadcn/ui. It is meant to
deploy on Vercel + Supabase cloud. `vercel.json` pins the functions to `bom1`
(Mumbai), next to the Supabase project (`ap-south-1`); keep them in the same
region or every query crosses the world.

Roles: `admin`, `internal` (staff) and `client`. A client belongs to one
company; a client with `is_client_admin` sees all of that company's tickets,
other clients only their own.

## Commands

```bash
npx supabase start          # local Supabase in Docker/OrbStack (must be running)
npx supabase db reset       # rebuild the DB from migrations + seed.sql (wipes data)
npm run db:types            # regenerate src/lib/database.types.ts from the local DB
npm run dev                 # Next.js at http://localhost:3000
npm run lint                # ESLint (Next core-web-vitals + TypeScript rules)
npm run build               # production build, also the full type check
npx supabase migration new <name>
```

Seed logins (password `password`): `admin@example.test`, `staff@example.test`,
`nurul@example.test` (staff),
`aisyah@acme.test` (client admin), `farid@acme.test` (client),
`daniel@borneo.test` (other company). Studio: http://127.0.0.1:54323.
Mailpit (all local email): http://127.0.0.1:54324.

There is no test runner yet. Before saying a change works, run `npm run lint`
and `npm run build`, and for anything touching access, check it by logging in as
the seeded users above.

## The rule that matters most: security lives in the database

**Row Level Security is the access control.** The browser can reach Supabase
directly with the publishable key, so anything not enforced by an RLS policy is
not enforced at all.

- Every new table gets `enable row level security` and explicit policies in the
  same migration. Never leave a table without policies or "temporarily" open.
- Never filter by company or owner in the app as the *only* protection
  (e.g. `.eq("company_id", …)` to hide other companies' tickets). Put it in a
  policy; app-side filters are for UX only.
- Policy helpers live in the `private` schema (`private.user_role()`,
  `private.user_company_id()`, `private.is_staff()`, `private.is_admin()`).
  They are `security definer` so a policy on `profiles` can read `profiles`
  without recursing. Reuse them; do not query `profiles` inside a policy.
- `src/proxy.ts` (Next 16's name for middleware; there is no `middleware.ts`)
  only refreshes the session and redirects logged-out visitors. It is a
  convenience, not protection.

## Supabase clients

| Client | File | Use |
|---|---|---|
| `createClient()` | `src/lib/supabase/server.ts` | Server Components, Server Actions, Route Handlers. Acts as the logged-in user, so RLS applies. Create one per request. |
| `createClient()` | `src/lib/supabase/client.ts` | `"use client"` components only. |
| `createAdminClient()` | `src/lib/supabase/admin.ts` | Secret key, **bypasses RLS**. Only in server code, only after `requireAdmin()`, only for things RLS cannot express (creating logins, writing profiles). |

- `SUPABASE_SECRET_KEY` must never get a `NEXT_PUBLIC_` prefix or reach a
  client file. Server modules start with `import "server-only"`; keep it.
- On the server, identify the user with `supabase.auth.getClaims()` (verifies
  the JWT) via `getCurrentUser()` in `src/lib/auth.ts`. Never trust
  `getSession()` on the server.

## Auth helpers (`src/lib/auth.ts`)

- `getCurrentUser()`: the user and profile, cached per request; redirects to
  `/login` if logged out or deactivated.
- `requireAdmin()`: call at the top of **every admin page and every admin
  Server Action**. A Server Action is a public POST endpoint; hiding the page
  does not protect it.
- `isStaff(user)`: admin or internal.

## Server Actions and forms

Mutations are Server Actions (`"use server"`) in an `actions.ts` next to the
page, used from client forms with `useActionState`. Follow the existing shape
(see `src/app/(app)/admin/users/actions.ts`):

1. Check who is calling (`requireAdmin()` / `getCurrentUser()`).
2. `formValues(formData)` then a Zod schema `.safeParse()`. Reuse the rules in
   `src/lib/forms.ts` (`requiredText`, `optionalText`, `checkbox`).
3. On failure return `invalid(error, values)`; on success `redirect()` or
   return `succeeded("…")`. Return type is always `FormState`.
4. `revalidatePath()` the pages that show what changed.

User text going into `.or()` / `.ilike()` filters must go through
`searchPattern()` in `src/lib/forms.ts`.

## Rich text and attachments

- Work log / reply HTML from the Tiptap editor is cleaned with `cleanHtml()`
  (`src/lib/sanitize.ts`) **both before saving and before rendering**. Keep the
  render-time pass: staff can write to the tables through the API directly.
- Uploads go through `filesFrom()` + `checkFiles()` (`src/lib/attachments.ts`):
  count, 10 MB limit and the file's real content type via `file-type`, not just
  the extension. Allowed types are in `src/lib/attachment-rules.ts`. Files live
  in a private Storage bucket and are served through
  `tickets/[reference]/files/[id]/[name]/route.ts` after an RLS-checked lookup.
  Never make the bucket public or hand out raw storage URLs.
- `next.config.ts` raises both `serverActions.bodySizeLimit` and
  `proxyClientMaxBodySize` to 52 MB for this; keep them in step with
  `MAX_FILES` × `MAX_FILE_BYTES` (5 × 10 MB) or uploads arrive cut off.

## Database and migrations

- Schema changes are new files in `supabase/migrations/` (plain SQL, applied in
  filename order). **Never edit a migration that has been pushed**; add a new
  one. Then `npx supabase db reset` and `npm run db:types`, and commit the
  regenerated `src/lib/database.types.ts` with the migration.
- The cloud project does not auto-grant new `public` tables to the API roles
  (local Supabase does). Every new table needs explicit `grant`s to
  `authenticated` and `service_role` in its migration, like
  `20261201000001_explicit_table_grants.sql`; without them it works locally
  but fails with "permission denied" in production.
- Use the generated `Database` types for every client and query. Do not
  hand-write row types or cast with `any`.
- Comment migrations the way the existing ones are: what the step does and why.
- Ticket rules that must hold however a row changes (reference numbers, change
  timeline, first-response time, SLA due dates) are triggers in SQL. Do not
  move them into Server Actions.

## Ticket workflow rules (`20261130000001`–`03`)

- **Fix type**: staff moving a ticket to Resolved (`code_change`/`data_fix`)
  or Closed (any, unless it already has one) must set `resolution_type`;
  `before_ticket_update()` enforces it. `needsResolutionType()` in
  `src/lib/tickets.ts` mirrors the rule only for the form.
- **Merging** goes through `merge_ticket()` / `unmerge_ticket()` (RPC);
  `merged_into_id` is not writable by users. A merged ticket is frozen for
  staff, and its reporter can see and follows the original
  (`private.reported_duplicate_of()`, `private.client_watchers()`). Leave
  merged duplicates out of compliance figures and reports
  (`.is("merged_into_id", null)`).
- Client-visible timeline types live in `private.client_visible_activity()`;
  add new activity types there if clients should see them.
- Seen tracking and work-log read markers are written only through
  `mark_entries_seen()` / `mark_work_logs_read()`, which check visibility.
- Muted emails are dropped in `private.queue_email()`, so every email,
  trigger or job, respects `profiles.muted_emails` (template names).

## SLA clock

- Deadlines and state are computed **in Postgres** (`20261021000007_sla.sql`):
  targets per priority, business hours, holidays, timezone from `sla_settings`
  (default `Asia/Kuala_Lumpur`), and a paused clock while the ticket waits on
  the client (pending, resolved, closed). Changing policies, hours or holidays
  re-times open tickets via triggers.
- The app only displays it: `src/lib/sla.ts` has labels, colours,
  `formatMinutes()` and `countdown()`. Do not recalculate due dates in
  TypeScript.

## Scheduled jobs and email

- `pg_cron` runs every minute inside Postgres: `sla-check`, `client-reminders`,
  `send-emails`, `clean-job-history`. Jobs and triggers **never send email**;
  they insert into `email_outbox`.
- `supabase/functions/send-emails` (Deno, not Node, excluded from ESLint)
  claims rows with `claim_emails()` and sends over SMTP. It authenticates the
  caller with `CRON_SECRET`, which must match `cron_secret` in Vault.
- Locally, Edge Functions do not restart with Docker. If emails queue but are
  not sent, run `npx supabase stop && npx supabase start`. Hot reload can miss
  edits to `templates.ts`.

## UI

- shadcn/ui components are in `src/components/ui` (generated; add new ones with
  the shadcn CLI rather than hand-writing them). App components are in
  `src/components`. Icons: `lucide-react`.
- Pages are Server Components by default. Add `"use client"` only for
  interactivity (forms, editor, charts), and keep data fetching on the server.
- Cache Components are deliberately off (`next.config.ts`): almost every page
  depends on the logged-in user.

## Environment

`.env.local` (never committed; copy `.env.example`): `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`,
`REPORT_COMPANY_NAME`. Edge Function settings go in `supabase/.env` (copy
`supabase/.env.example`). Never commit real keys, and never print them in logs or
error messages.

## Don'ts

- Don't add a table, view or Storage bucket without RLS.
- Don't use `createAdminClient()` to get around a policy that blocks you; fix
  or add the policy.
- Don't create `middleware.ts`, use `getSession()` on the server, or follow
  Next.js 14/15 examples without checking `node_modules/next/dist/docs/`.
- Don't render user HTML without `cleanHtml()`.
- Don't run `npx supabase db reset` against a linked cloud project, or
  `db push` without being asked.
