import { notFound } from "next/navigation";
import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Serves one attachment: /tickets/TKT-2026-00001/files/12/TKT-2026-00001-1.png
 *
 * The bucket is private, so files are only reachable through here. The
 * lookup runs as the logged-in user, so RLS decides: someone who may not see
 * the attachment (another company, an internal note) gets a 404.
 *
 * The trailing name is ignored; it only gives the browser tab a readable
 * title, like the Laravel app.
 */
export async function GET(_request: NextRequest, { params }: RouteContext<"/tickets/[reference]/files/[id]/[name]">) {
  const { reference, id } = await params;
  const supabase = await createClient();

  const { data: attachment } = await supabase
    .from("ticket_attachments")
    .select("path, display_name, mime_type, ticket:tickets!inner(reference)")
    .eq("id", Number(id))
    .eq("ticket.reference", decodeURIComponent(reference))
    .maybeSingle();

  if (!attachment) {
    notFound();
  }

  const { data: file, error } = await supabase.storage.from("attachments").download(attachment.path);

  if (error || !file) {
    notFound();
  }

  // Images and PDFs open in the browser; anything else downloads.
  const inline = attachment.mime_type.startsWith("image/") || attachment.mime_type === "application/pdf";

  return new Response(file, {
    headers: {
      "Content-Type": attachment.mime_type,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${attachment.display_name}"`,
      // Never let the browser guess a different type from the contents.
      "X-Content-Type-Options": "nosniff",
      // Ask this app every time, so a deleted file, or one the user has lost
      // access to, stops opening at once instead of coming from the cache.
      "Cache-Control": "private, no-cache",
    },
  });
}
