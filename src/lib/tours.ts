import "server-only";
import type { TourStep } from "@/components/guided-tour";
import { APP_NAME } from "@/components/app-logo";
import { getCurrentUser, type CurrentUser } from "@/lib/auth";

/*
 * The guided tours clients get the first time they open the dashboard, the
 * ticket list and the bug report form (Laravel's Tour enum and <x-tour> steps).
 * Steps point at elements by their data-tour attribute.
 */

/** Clients only, the first time, or again when asked for with ?tour=1 (from the User Manual). */
export async function shouldShowTour(tour: string, requested: string | string[] | undefined): Promise<boolean> {
  const user = await getCurrentUser();
  return user.role === "client" && (requested === "1" || !(tour in user.completedTours));
}

const ticketsLabel = (user: CurrentUser) => (user.isClientAdmin ? "Company Tickets" : "My Tickets");

export function dashboardTour(user: CurrentUser): TourStep[] {
  return [
    { title: `Welcome to ${APP_NAME}`, body: "Here is a quick look around. It takes under a minute." },
    {
      target: "report-bug",
      title: "Report a bug",
      body: "Found a problem? Start here. Choose the system, describe what happened and attach screenshots. You get a reference number straight away.",
    },
    {
      target: "notices",
      title: "When we need you",
      body: "An orange notice means we are waiting for your reply. A green one means a fix is ready for you to check. Click the link to go straight to those tickets.",
    },
    {
      target: "stats",
      title: "Your tickets at a glance",
      body: "How many of your tickets are open, how many are waiting for your reply, and how many we fixed recently. Click a number to see those tickets.",
    },
    {
      target: "recent-tickets",
      side: "top",
      title: "Recent tickets",
      body: "Your latest tickets with their status and deadline. Click a title to open the ticket, read our replies and answer us.",
    },
    {
      target: ["nav-tickets", "nav-toggle"],
      side: "right",
      title: ticketsLabel(user),
      body: user.isClientAdmin
        ? "Every ticket reported by anyone in your company. Search, filter and sort the list to find one quickly."
        : "Every ticket you have reported. Search, filter and sort the list to find one quickly.",
    },
    {
      target: ["nav-manual", "nav-toggle"],
      side: "right",
      title: "Need more detail?",
      body: "The User Manual explains every step, from choosing a severity to confirming a fix. You can replay this tour from there.",
    },
    {
      target: ["user-menu", "user-menu-mobile"],
      side: "right",
      title: "Your account",
      body: "Click your name to open Settings: change your name or password, choose which emails you get, or make the text larger.",
    },
    { title: "You are all set", body: "Click Finish to start. We will email you whenever a ticket changes or gets a reply." },
  ];
}

export function ticketsTour(user: CurrentUser): TourStep[] {
  return [
    {
      title: ticketsLabel(user),
      body: user.isClientAdmin ? "Every ticket reported by anyone in your company, newest first." : "Every ticket you have reported, newest first.",
    },
    {
      target: "ticket-filters",
      title: "Find a ticket",
      body: "Search by reference number or title, or narrow the list by status, severity, system, SLA state or the date submitted. Once you have filtered, click Save view to keep those filters one click away.",
    },
    {
      target: "ticket-row",
      title: "Reading a row",
      body: "The status shows where a ticket is. Pending Client means we are waiting for your reply. The SLA badge shows whether we are on track to fix it in time.",
    },
    {
      target: "ticket-list",
      side: "top",
      title: "Open a ticket",
      body: "Click a reference or title to open the ticket, where you can reply, add files and confirm a fix. Use the sort list above to change the order.",
    },
    { target: "report-bug", title: "Report another bug", body: "Found something new? Start a new ticket from here." },
    { title: "That is the list", body: "Click Finish to carry on." },
  ];
}

export function reportBugTour(): TourStep[] {
  return [
    {
      title: "Reporting a bug",
      body: "This form tells our team what went wrong. We have filled it in with an example of a helpful report; the form is emptied again when the tour ends.",
    },
    {
      target: "ticket-basics",
      title: "Which system, and what is wrong",
      body: "Choose the system that has the problem, then write a one-line summary, for example “Invoice PDF shows the wrong total”.",
    },
    {
      target: "ticket-type",
      title: "Type of issue and environment",
      body: "Production is the live system your staff use every day. Choose Staging / UAT if you found the problem while testing.",
    },
    {
      target: "ticket-severity",
      side: "top",
      title: "How severe is it?",
      body: "This sets how quickly we must respond and fix it; the target is shown underneath. Please choose honestly. We may adjust it after reviewing your report.",
    },
    {
      target: "ticket-details",
      side: "left",
      title: "Details and screenshots",
      body: "Describe what happened and what you expected instead. Steps to reproduce and screenshots are optional, but they help us fix it much faster.",
    },
    {
      target: "ticket-submit",
      side: "top",
      title: "Submit",
      body: "Click Submit ticket. You get a reference number straight away, and an email each time the ticket changes or we reply.",
    },
  ];
}

/** The example report the form shows during its tour (Laravel's TourSample::bugReport()). */
export const SAMPLE_BUG_REPORT = {
  title: "Invoice PDF shows the wrong total",
  category: "bug",
  priority: "high",
  environment: "production",
  description:
    "When I download the PDF of an invoice that has a discount, the total at the bottom ignores the discount. For invoice INV-1043 the screen shows 900.00 but the PDF shows 1,000.00. I expected the PDF to show the same total as the screen. No error message appears.",
  steps_to_reproduce: "1. Go to Invoices and open INV-1043\n2. Click Download PDF\n3. Compare the total in the PDF with the one on screen",
};
