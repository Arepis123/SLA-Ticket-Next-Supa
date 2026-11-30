import { Card, CardContent } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/*
 * Calendar heatmap of tickets opened per day over the last 12 weeks, like the
 * Laravel <x-ticket-heatmap>: columns are ISO weeks (Monday first), rows are
 * weekdays, and the shade is 0, 1, 2 or 3+ tickets. Days are counted in the
 * app's timezone, Asia/Kuala_Lumpur, like everything else on the dashboard.
 */

const WEEKS = 12;
const LEVELS = ["bg-blue-100 dark:bg-blue-200", "bg-blue-300 dark:bg-blue-300", "bg-blue-500 dark:bg-blue-500", "bg-blue-900 dark:bg-blue-600"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TIMEZONE = "Asia/Kuala_Lumpur";

/** "2026-11-30" for a moment, in Malaysian time. */
const dayOf = (value: Date | string) => new Date(value).toLocaleDateString("en-CA", { timeZone: TIMEZONE });

/** Date-only arithmetic on "YYYY-MM-DD", done in UTC so no timezone can shift the day. */
function addDays(date: string, days: number): string {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

function isoWeek(date: string): number {
  const day = new Date(`${date}T00:00:00Z`);
  // Thursday of this week decides the year the week belongs to.
  day.setUTCDate(day.getUTCDate() + 3 - ((day.getUTCDay() + 6) % 7));
  // 4 January is always in week 1.
  const jan4 = new Date(Date.UTC(day.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((day.getTime() - jan4.getTime()) / 86400000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
}

const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-MY", { ...options, timeZone: "UTC" });

/** The first day shown: Monday, 11 weeks before this week's Monday. Pass it to the query. */
export function heatmapStart(now = new Date()): string {
  const today = dayOf(now);
  const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(today, -weekday - (WEEKS - 1) * 7);
}

export function TicketHeatmap({ createdAt, className }: { createdAt: string[]; className?: string }) {
  const today = dayOf(new Date());
  const start = heatmapStart();

  const counts = new Map<string, number>();
  for (const at of createdAt) {
    const day = dayOf(at);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }

  const weeks = Array.from({ length: WEEKS }, (_, week) => {
    const weekStart = addDays(start, week * 7);
    return {
      start: weekStart,
      number: isoWeek(weekStart),
      month: format(weekStart, { month: "short" }),
      days: Array.from({ length: 7 }, (_, offset) => {
        const date = addDays(weekStart, offset);
        return date > today ? null : { date, count: counts.get(date) ?? 0 };
      }),
    };
  });

  const total = weeks.flatMap((week) => week.days).reduce((sum, day) => sum + (day?.count ?? 0), 0);

  return (
    <Card className={className}>
      <CardContent>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-heading text-base font-medium">Tickets opened — last 12 weeks</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {total} {total === 1 ? "ticket" : "tickets"} opened
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground" aria-hidden>
            <span>Less</span>
            {LEVELS.map((level) => (
              <span key={level} className={cn("size-3 rounded-sm", level)} />
            ))}
            <span>More</span>
          </div>
        </div>

        <div className="mt-6 overflow-x-auto">
          <div className="grid min-w-[28rem] grid-cols-[auto_repeat(12,minmax(0,1fr))] gap-1 text-xs text-muted-foreground">
            {/* Month labels on the first week of each month. */}
            <span />
            {weeks.map((week, index) => (
              <span key={week.start} className="truncate pb-1">
                {index === 0 || week.month !== weeks[index - 1].month ? week.month : ""}
              </span>
            ))}

            {WEEKDAYS.map((weekday, row) => [
              <span key={weekday} className="pr-2 text-right leading-6">
                {weekday}
              </span>,
              ...weeks.map((week) => {
                const day = week.days[row];
                if (!day) return <div key={`${week.start}-${row}`} className={cn("h-6 rounded", LEVELS[0])} />;

                const level = Math.min(day.count, 3);
                const isToday = day.date === today;
                const label = format(day.date, { weekday: "short", day: "2-digit", month: "short", year: "numeric" });

                return (
                  <Tooltip key={day.date}>
                    <TooltipTrigger asChild>
                      <div className={cn("group flex h-6 w-full cursor-default items-center justify-center rounded", LEVELS[level])}>
                        {/* A dot marks today, and the square under the pointer. White would vanish on the palest one. */}
                        <span
                          className={cn(
                            "size-1.5 rounded-full shadow-sm transition-opacity",
                            level === 0 ? "bg-blue-500" : "bg-white",
                            isToday ? "opacity-100" : "opacity-0 group-hover:opacity-100",
                          )}
                        />
                        <span className="sr-only">
                          {isToday ? "Today, " : ""}
                          {label}: {day.count}
                        </span>
                      </div>
                    </TooltipTrigger>
                    <TooltipContent>
                      {label}
                      {isToday && " · Today"} — {day.count} {day.count === 1 ? "ticket" : "tickets"} opened
                    </TooltipContent>
                  </Tooltip>
                );
              }),
            ])}

            {/* ISO week numbers, oldest first. */}
            <span />
            {weeks.map((week) => (
              <span key={week.start} className="pt-1 text-center">
                W{week.number}
              </span>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
