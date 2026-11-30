# SLA Ticket (Next.js + Supabase)

A rebuild of the Laravel SLA Ticket system, as a way to learn Next.js and
Supabase. Built one step at a time; see [Roadmap](#roadmap).

## What you need installed

| Tool | Why | How to get it |
|---|---|---|
| Node.js 20 or newer | Runs Next.js | Already installed (`node -v`) |
| Docker Desktop **or** OrbStack | Runs a full Supabase (database, auth, storage, email inbox) on your Mac | [docker.com/products/docker-desktop](https://www.docker.com/products/docker-desktop/) or `brew install orbstack` (lighter, recommended on Apple Silicon) |
| Supabase CLI | Starts local Supabase, runs migrations | Already in this project: `npx supabase …` (installed as a dev dependency) |

Optional, but helpful in VS Code: the **ESLint**, **Tailwind CSS IntelliSense**
and **PostgreSQL** (or "Supabase") extensions.

You do **not** need a Supabase account to develop locally. You need one
(free) only when you deploy, or if you would rather skip Docker; see
[Using Supabase cloud instead](#using-supabase-cloud-instead-of-docker).

## First-time setup

```bash
# 1. Install the JavaScript packages (already done once; repeat after a fresh clone)
npm install

# 2. Start local Supabase (Docker/OrbStack must be running). The first run
#    downloads images and takes a few minutes.
npx supabase start

# 3. Create .env.local from the example, then paste in the "API URL",
#    "Publishable key" and "Secret key" that `supabase start` printed
#    (run `npx supabase status` to see them again).
cp .env.example .env.local

# 4. Build the database from supabase/migrations and load supabase/seed.sql
npx supabase db reset

# 5. Start Next.js
npm run dev
```

Open <http://localhost:3000> and log in with any of these (password: `password`):

| Email | Who |
|---|---|
| `admin@example.test` | Admin |
| `staff@example.test` | Internal staff |
| `aisyah@acme.test` | Client admin at Acme Retail (sees all Acme tickets) |
| `farid@acme.test` | Client at Acme Retail (sees only own tickets) |
| `daniel@borneo.test` | Client at Borneo Logistics |

Log in as different people and compare the "systems" list on the dashboard:
that difference comes entirely from Row Level Security in the database.

### Useful local URLs

- <http://127.0.0.1:54323> — **Supabase Studio**: browse tables, run SQL, see users
- <http://127.0.0.1:54324> — **Mailpit**: every email the app sends lands here

## Day-to-day commands

| Command | What it does |
|---|---|
| `npm run dev` | Start Next.js at localhost:3000 |
| `npx supabase start` / `stop` | Start / stop local Supabase |
| `npx supabase migration new <name>` | New empty SQL file in `supabase/migrations` |
| `npx supabase db reset` | Rebuild the local database from migrations + seed (wipes data) |
| `npx supabase gen types typescript --local > src/lib/database.types.ts` | TypeScript types from the database |
| `npm run lint` / `npm run build` | Check code / production build |

## How this maps to the Laravel app

| Laravel | Here |
|---|---|
| `routes/web.php` + Livewire components | Folders in `src/app/`: a folder is a URL, `page.tsx` is the page |
| Controller actions, Livewire methods | Server Actions (`"use server"` functions, e.g. `src/app/login/actions.ts`) |
| `Auth::user()` | `getCurrentUser()` in `src/lib/auth.ts` |
| Middleware | `src/proxy.ts` |
| Migrations, seeders | `supabase/migrations/*.sql`, `supabase/seed.sql` (plain SQL) |
| Gates and Policies | Row Level Security policies in the migrations |
| `.env` | `.env.local` (never committed) |

## Project layout

```
src/
  proxy.ts               Runs before every request: refreshes the login, redirects to /login
  lib/auth.ts            getCurrentUser(), role helpers
  lib/supabase/          Supabase clients for the server and the browser
  app/
    layout.tsx           Outer HTML for every page
    login/               Login page, form and server actions
    (app)/layout.tsx     Header for logged-in pages ("(app)" is not part of the URL)
    (app)/dashboard/     /dashboard
supabase/
  config.toml            Local Supabase settings (sign-ups are off)
  migrations/            Database schema and access rules, applied in filename order
  seed.sql               Sample companies, systems and users
```

## Roadmap

1. **Auth and roles** — login, logout, forgot / reset password, admin / staff / client, Row Level Security ✅
2. **Admin** — manage clients, systems and users (creating logins with the secret key) ✅
3. **Tickets** — report a bug, list with filters, ticket page, RLS so clients see only what they should ✅
4. **Conversation** — replies, internal notes, work logs (Tiptap editor), status / priority / assignee, client confirm or reopen, timeline ✅
   - Not yet: merging duplicate tickets, and the work log "unread" badge
5. **Attachments** — files on reports, replies and work logs, private Supabase Storage bucket, checked by content, renamed TKT-…-1.png ✅
6. **SLA clock** — targets per priority, office hours and holidays, pause while waiting on the client, live state (computed in Postgres), admin SLA settings ✅
7. **Scheduled jobs** — SLA breach and at-risk alerts, auto-close, 08:00 / 14:00 client reminders, email outbox + `send-emails` Edge Function, admin Jobs page ✅
8. **Notifications** — emails for new tickets, assignments, replies, internal notes, work logs and status changes, sent within seconds ✅
9. **Reports** — SLA performance by period, client and system, trend chart, breakdowns, CSV and PDF export ✅

## Scheduled jobs and emails

The jobs run **inside Postgres** with `pg_cron` (every minute): SLA check, auto-close, client
reminders, and waking the email sender. Jobs never send email themselves; they add rows to
`email_outbox`, and the `send-emails` Edge Function (`supabase/functions/send-emails`) sends them
over SMTP. Admins can watch it all on **Jobs** in the app, or in Studio under Integrations → Cron.

**Locally** it works out of the box after `cp supabase/.env.example supabase/.env` and
`npx supabase start`: email goes to Mailpit (<http://127.0.0.1:54324>). The jobs only run while
Docker is running.

Ticket events (new ticket, reply, work log, status change, assignment) are queued by triggers in
the `20261021000010` migration and sent straight away; the every-minute job retries any that fail.

> **After Docker or your Mac restarts:** every Supabase container comes back by itself *except*
> Edge Functions (the CLI gives that one no restart policy), so emails queue up but are not sent,
> and `npx supabase start` alone does not start it while the rest is running. Run
> `npx supabase stop && npx supabase start`. The Jobs page warns when emails have waited more than 5 minutes.

> **Editing the function locally:** hot reload can miss changes to files `index.ts` imports (it
> missed an edit to `templates.ts` once). If emails still look old, restart the runtime:
> `docker restart supabase_edge_runtime_SLA-Ticket-Next-Supa` (or `npx supabase stop && npx supabase start`).

**On Supabase cloud**, once:

```bash
# 1. The function's settings (use your own SMTP provider; Resend shown)
npx supabase secrets set CRON_SECRET=$(openssl rand -hex 32) \
  SMTP_HOST=smtp.resend.com SMTP_PORT=465 SMTP_USER=resend SMTP_PASS=<api key> \
  SMTP_FROM="SLA Ticket <support@your-domain.com>" APP_URL=https://your-app.example.com

# 2. Deploy the function
npx supabase functions deploy send-emails
```

```sql
-- 3. In the dashboard's SQL editor: tell the database where the function is,
--    with the same CRON_SECRET as above (`npx supabase secrets list` shows it hashed,
--    so keep the value from step 1).
select vault.create_secret('https://<project-ref>.supabase.co/functions/v1', 'functions_url');
select vault.create_secret('<the CRON_SECRET from step 1>', 'cron_secret');
```

Password reset emails are sent by Supabase Auth, not this function: set the same SMTP details under
Authentication → Emails → SMTP Settings, and paste `supabase/templates/recovery.html` into the
"Reset password" template.

## Using Supabase cloud instead of Docker

1. Create a free project at <https://supabase.com/dashboard>.
2. `npx supabase login`, then `npx supabase link --project-ref <your-project-ref>`.
3. `npx supabase db push` to apply the migrations. Seed data is local-only;
   paste `supabase/seed.sql` into the dashboard's SQL editor if you want it.
4. Put the project's URL and keys (Project Settings → API Keys) in `.env.local`.
5. In Authentication → Sign In / Providers, turn off "Allow new users to sign up".
