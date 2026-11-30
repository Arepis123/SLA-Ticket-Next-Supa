import "server-only";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { Breakdown, ReportTicket, Summary } from "@/lib/reports";
import { SLA_LABELS, isSlaState } from "@/lib/sla";
import { PRIORITY_LABELS, STATUS_LABELS, type TicketPriority, type TicketStatus } from "@/lib/tickets";

/*
 * The PDF version of the report, the Laravel pdf/report.blade.php letterhead.
 * @react-pdf/renderer draws these components straight into a PDF: <View> is a
 * box, <Text> is text, and styles are a subset of CSS (flexbox for layout).
 * Only its own components work here, not HTML or Tailwind.
 */

const ink = "#18181b";
const muted = "#52525b";
const faint = "#71717a";
const line = "#e4e4e7";

const s = StyleSheet.create({
  page: { paddingTop: 28, paddingHorizontal: 32, paddingBottom: 44, fontSize: 8, fontFamily: "Helvetica", color: ink },
  header: { flexDirection: "row", alignItems: "center", borderBottomWidth: 2, borderBottomColor: ink, paddingBottom: 8 },
  logoBox: { width: "25%" },
  logo: { height: 56, objectFit: "contain", objectPositionX: 0 },
  nameBox: { width: "50%", alignItems: "center" },
  company: { fontSize: 16, fontFamily: "Helvetica-Bold" },
  title: { fontSize: 11, color: muted, marginTop: 2 },
  meta: { width: "25%", alignItems: "flex-end", color: muted, lineHeight: 1.5 },
  bold: { fontFamily: "Helvetica-Bold", color: ink },
  stats: { flexDirection: "row", marginTop: 14 },
  stat: { flex: 1, borderWidth: 1, borderColor: "#d4d4d8", padding: 7, marginLeft: -1 },
  statLabel: { color: muted, fontSize: 7 },
  statValue: { fontSize: 13, fontFamily: "Helvetica-Bold", marginTop: 2 },
  h2: { fontSize: 11, fontFamily: "Helvetica-Bold", marginTop: 16, marginBottom: 5 },
  headRow: { flexDirection: "row", backgroundColor: ink, color: "#ffffff", fontFamily: "Helvetica-Bold", fontSize: 7 },
  row: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: line },
  even: { backgroundColor: "#fafafa" },
  cell: { paddingVertical: 4, paddingHorizontal: 5 },
  num: { textAlign: "center" },
  breached: { color: "#dc2626", fontFamily: "Helvetica-Bold" },
  met: { color: "#059669" },
  faint: { color: faint },
  footer: { position: "absolute", bottom: 18, left: 32, right: 32, flexDirection: "row", justifyContent: "space-between", fontSize: 7, color: faint },
});

const percent = (value: number | null) => (value === null ? "—" : `${value}%`);

/** "21 Oct 2026, 14:05" in Malaysian time. */
const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

export type ReportPdfProps = {
  companyName: string;
  logo: Buffer | null;
  period: string;
  client: string;
  system: string;
  generated: string;
  summary: Summary;
  breakdowns: Breakdown[];
  tickets: ReportTicket[];
};

export function ReportPdf({ companyName, logo, period, client, system, generated, summary, breakdowns, tickets }: ReportPdfProps) {
  const stats: [string, string | number][] = [
    ["Tickets opened", summary.opened],
    ["Resolved", summary.resolved],
    ["SLA breached", summary.breached],
    ["Resolution SLA compliance", percent(summary.compliance)],
    ["First-response SLA compliance", percent(summary.responseCompliance)],
    ["Avg. first response", summary.avgResponse ?? "—"],
    ["Avg. resolution time", summary.avgResolution ?? "—"],
  ];

  return (
    <Document title={`SLA Performance Report — ${period}`} author={companyName}>
      <Page size="A4" orientation="landscape" style={s.page}>
        {/* "fixed" repeats an element on every page; render() gets the page numbers. */}
        <View style={s.footer} fixed>
          <Text>
            {companyName} · SLA Performance Report · {generated}
          </Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>

        <View style={s.header}>
          <View style={s.logoBox}>
            {/* react-pdf's <Image>, not HTML <img>: it has no alt; the company name beside it says the same. */}
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            {logo && <Image src={{ data: logo, format: "png" }} style={s.logo} />}
          </View>
          <View style={s.nameBox}>
            <Text style={s.company}>{companyName}</Text>
            <Text style={s.title}>SLA Performance Report</Text>
          </View>
          <View style={s.meta}>
            <Text>
              <Text style={s.bold}>Period: </Text>
              {period}
            </Text>
            <Text>
              <Text style={s.bold}>Client: </Text>
              {client}
            </Text>
            <Text>
              <Text style={s.bold}>System: </Text>
              {system}
            </Text>
          </View>
        </View>

        <View style={s.stats}>
          {stats.map(([label, value]) => (
            <View key={label} style={s.stat}>
              <Text style={s.statLabel}>{label}</Text>
              <Text style={s.statValue}>{value}</Text>
            </View>
          ))}
        </View>

        {breakdowns
          .filter((breakdown) => breakdown.rows.length > 0)
          .map((breakdown) => (
            // wrap={false}: keep a short table on one page instead of splitting it.
            <View key={breakdown.key} wrap={false}>
              <Text style={s.h2}>By {breakdown.label.toLowerCase()}</Text>
              <View style={s.headRow}>
                <Text style={[s.cell, { width: "34%" }]}>{breakdown.label}</Text>
                {["Opened", "Resolved", "Still open", "Breached", "SLA compliance", "Avg. resolution"].map((heading) => (
                  <Text key={heading} style={[s.cell, s.num, { width: "11%" }]}>
                    {heading}
                  </Text>
                ))}
              </View>
              {breakdown.rows.map((row, index) => (
                <View key={row.key} style={[s.row, index % 2 === 1 ? s.even : {}]}>
                  <Text style={[s.cell, { width: "34%" }]}>{row.label}</Text>
                  <Text style={[s.cell, s.num, { width: "11%" }]}>{row.opened}</Text>
                  <Text style={[s.cell, s.num, { width: "11%" }]}>{row.resolved}</Text>
                  <Text style={[s.cell, s.num, { width: "11%" }]}>{row.open}</Text>
                  <Text style={[s.cell, s.num, { width: "11%" }, row.breached > 0 ? s.breached : {}]}>{row.breached}</Text>
                  <Text style={[s.cell, s.num, { width: "11%" }]}>{percent(row.compliance)}</Text>
                  <Text style={[s.cell, s.num, { width: "11%" }]}>{row.avgResolution ?? "—"}</Text>
                </View>
              ))}
            </View>
          ))}

        {/* Title and column headings stay together, and move to the next page
            if there is no room for at least a couple of rows under them. */}
        <View wrap={false} minPresenceAhead={50}>
          <Text style={s.h2}>Tickets ({tickets.length})</Text>
          <View style={s.headRow}>
            {TICKET_COLUMNS.map(([heading, width]) => (
              <Text key={heading} style={[s.cell, { width }]}>
                {heading}
              </Text>
            ))}
          </View>
        </View>
        {tickets.map((ticket, index) => {
          const state = isSlaState(ticket.sla_state) ? ticket.sla_state : null;
          return (
            <View key={ticket.reference} style={[s.row, index % 2 === 1 ? s.even : {}]} wrap={false}>
              <Text style={[s.cell, { width: TICKET_COLUMNS[0][1] }]}>{ticket.reference}</Text>
              <View style={[s.cell, { width: TICKET_COLUMNS[1][1] }]}>
                <Text>{ticket.company?.name}</Text>
                <Text style={s.faint}>{ticket.project?.name}</Text>
              </View>
              <Text style={[s.cell, { width: TICKET_COLUMNS[2][1] }]}>{ticket.reporter?.name}</Text>
              <Text style={[s.cell, { width: TICKET_COLUMNS[3][1] }]}>{ticket.title.length > 70 ? `${ticket.title.slice(0, 69)}…` : ticket.title}</Text>
              <Text style={[s.cell, { width: TICKET_COLUMNS[4][1] }]}>{PRIORITY_LABELS[ticket.priority as TicketPriority]}</Text>
              <Text style={[s.cell, { width: TICKET_COLUMNS[5][1] }]}>{STATUS_LABELS[ticket.status as TicketStatus]}</Text>
              <Text style={[s.cell, { width: TICKET_COLUMNS[6][1] }]}>{ticket.assignee?.name ?? "—"}</Text>
              <Text style={[s.cell, { width: TICKET_COLUMNS[7][1] }]}>{when(ticket.created_at)}</Text>
              <Text style={[s.cell, { width: TICKET_COLUMNS[8][1] }]}>{when(ticket.resolved_at)}</Text>
              <Text style={[s.cell, { width: TICKET_COLUMNS[9][1] }, state === "breached" ? s.breached : state === "met" ? s.met : {}]}>
                {state ? SLA_LABELS[state] : "—"}
              </Text>
            </View>
          );
        })}
        {tickets.length === 0 && (
          <View style={s.row}>
            <Text style={[s.cell, s.faint, { width: "100%", textAlign: "center" }]}>No tickets were opened in this period.</Text>
          </View>
        )}
      </Page>
    </Document>
  );
}

// Heading and width of each ticket column; the widths add up to 100%.
const TICKET_COLUMNS: [string, string][] = [
  ["Reference", "10%"],
  ["Client / System", "13%"],
  ["Reported by", "10%"],
  ["Title", "20%"],
  ["Priority", "6%"],
  ["Status", "8%"],
  ["Assignee", "9%"],
  ["Opened", "9%"],
  ["Resolved", "9%"],
  ["SLA", "6%"],
];
