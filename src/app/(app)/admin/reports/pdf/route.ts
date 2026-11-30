import { readFile } from "node:fs/promises";
import path from "node:path";
import { createElement, type ReactElement } from "react";
import { renderToBuffer, type DocumentProps } from "@react-pdf/renderer";
import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { breakdowns, exportFilename, filtersFrom, formatDay, loadReportTickets, summary } from "@/lib/reports";
import { createClient } from "@/lib/supabase/server";
import { ReportPdf } from "../report-pdf";

// The name and logo on the letterhead (Laravel's config('sla.company')).
const COMPANY_NAME = process.env.REPORT_COMPANY_NAME ?? "Enigmatic Solutions";
const LOGO_PATH = path.join(process.cwd(), "public/images/enigmatic-solutions-logo.png");

/**
 * The report as a PDF. Like the CSV route, it checks for an admin itself:
 * Route Handlers skip the admin layout.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (user.role !== "admin") {
    return new Response("Not found", { status: 404 });
  }

  const filters = filtersFrom(Object.fromEntries(request.nextUrl.searchParams));
  const supabase = await createClient();

  const [tickets, { data: company }, { data: system }, logo] = await Promise.all([
    loadReportTickets(supabase, filters),
    filters.company ? supabase.from("companies").select("name").eq("id", Number(filters.company)).maybeSingle() : { data: null },
    filters.system ? supabase.from("projects").select("name").eq("id", Number(filters.system)).maybeSingle() : { data: null },
    // No logo file is not an error: the letterhead just goes without.
    readFile(LOGO_PATH).catch(() => null),
  ]);

  const generatedAt = new Date().toLocaleString("en-GB", {
    timeZone: "Asia/Kuala_Lumpur",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  // A .ts file cannot contain JSX, so the document is created with createElement.
  // renderToBuffer wants a <Document>; ReportPdf returns one, which TypeScript
  // cannot see through the wrapper component, hence the cast.
  const pdf = await renderToBuffer(
    createElement(ReportPdf, {
      companyName: COMPANY_NAME,
      logo,
      period: `${formatDay(filters.start)} – ${formatDay(filters.end)}`,
      client: company?.name ?? "All clients",
      system: system?.name ?? "All systems",
      generated: `Generated ${generatedAt} by ${user.name}`,
      summary: summary(tickets),
      breakdowns: breakdowns(tickets),
      tickets,
    }) as ReactElement<DocumentProps>,
  );

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${exportFilename(filters, "pdf")}"`,
      "Cache-Control": "no-store",
    },
  });
}
