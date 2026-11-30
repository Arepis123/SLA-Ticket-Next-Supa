// Sends the emails waiting in public.email_outbox.
//
// An Edge Function is a small TypeScript program Supabase runs on request
// (Deno, not Node). pg_cron calls this one every minute while the outbox has
// mail (private.wake_email_sender in the step 7 migration). It is also safe to
// call by hand: claim_emails() hands each email to exactly one caller.
//
// Settings (secrets), see README "Emails":
//   CRON_SECRET   must match the cron_secret in Vault; proves the caller is our database
//   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM   where to send through
//   APP_URL       the Next.js app, for links in emails
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase itself.

import "@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";
import { render, type OutboxEmail } from "./templates.ts";

const env = (name: string, fallback?: string) => Deno.env.get(name) ?? fallback;

const transport = nodemailer.createTransport({
  host: env("SMTP_HOST", "inbucket"),
  port: Number(env("SMTP_PORT", "1025")),
  // Port 465 speaks TLS from the start; 587/1025 upgrade (or not) later.
  secure: env("SMTP_PORT") === "465",
  auth: env("SMTP_USER") ? { user: env("SMTP_USER")!, pass: env("SMTP_PASS") ?? "" } : undefined,
});

// The secret key bypasses RLS; it never leaves this function.
const supabase = createClient(env("SUPABASE_URL")!, env("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

export default {
  async fetch(request: Request): Promise<Response> {
    // verify_jwt is off for this function (config.toml), so anyone could call
    // the URL. Only a caller that knows the shared secret gets past here.
    const secret = env("CRON_SECRET");
    if (!secret || request.headers.get("x-cron-secret") !== secret) {
      return new Response("Not found", { status: 404 });
    }

    const { data: emails, error } = await supabase.rpc("claim_emails", { p_limit: 20 });
    if (error) {
      console.error("claim_emails failed:", error.message);
      return Response.json({ error: error.message }, { status: 500 });
    }

    let sent = 0;
    let failed = 0;

    for (const email of (emails ?? []) as OutboxEmail[]) {
      try {
        const { subject, html, text } = render(email, env("APP_URL", "http://localhost:3000")!);

        await transport.sendMail({
          from: env("SMTP_FROM", "SLA Ticket <no-reply@sla-ticket.test>"),
          to: email.to_name ? { name: email.to_name, address: email.to_email } : email.to_email,
          subject,
          html,
          text,
        });

        await supabase.rpc("finish_email", { p_id: email.id });
        sent++;
      } catch (sendError) {
        // Recorded on the row; claim_emails() tries again later, up to 5 times.
        const message = sendError instanceof Error ? sendError.message : String(sendError);
        console.error(`Email ${email.id} to ${email.to_email} failed:`, message);
        await supabase.rpc("finish_email", { p_id: email.id, p_error: message.slice(0, 500) });
        failed++;
      }
    }

    return Response.json({ sent, failed });
  },
};
