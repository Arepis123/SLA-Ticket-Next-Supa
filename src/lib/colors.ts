/*
 * Flux's named colours, so badges, callouts and bars can say color="amber"
 * like the Laravel app (TicketStatus::color() etc.).
 *
 * Every class is written out in full: Tailwind only generates classes it can
 * find as plain text, so "bg-" + color + "-500" would never be generated.
 * "zinc" maps to neutral, as the Laravel app.css does.
 */

export type Color =
  | "zinc"
  | "red"
  | "orange"
  | "amber"
  | "yellow"
  | "green"
  | "emerald"
  | "teal"
  | "cyan"
  | "sky"
  | "blue"
  | "indigo"
  | "violet"
  | "purple"
  | "rose";

/** Tinted background with dark text: <flux:badge color="…">, also used for icon avatars. */
export const TONE: Record<Color, string> = {
  zinc: "bg-neutral-400/15 text-neutral-700 dark:bg-neutral-400/40 dark:text-neutral-200",
  red: "bg-red-400/20 text-red-700 dark:bg-red-400/40 dark:text-red-200",
  orange: "bg-orange-400/20 text-orange-700 dark:bg-orange-400/40 dark:text-orange-200",
  amber: "bg-amber-400/25 text-amber-700 dark:bg-amber-400/40 dark:text-amber-200",
  yellow: "bg-yellow-400/25 text-yellow-800 dark:bg-yellow-400/40 dark:text-yellow-200",
  green: "bg-green-400/20 text-green-700 dark:bg-green-400/40 dark:text-green-200",
  emerald: "bg-emerald-400/20 text-emerald-700 dark:bg-emerald-400/40 dark:text-emerald-200",
  teal: "bg-teal-400/20 text-teal-700 dark:bg-teal-400/40 dark:text-teal-200",
  cyan: "bg-cyan-400/20 text-cyan-700 dark:bg-cyan-400/40 dark:text-cyan-200",
  sky: "bg-sky-400/20 text-sky-700 dark:bg-sky-400/40 dark:text-sky-200",
  blue: "bg-blue-400/20 text-blue-700 dark:bg-blue-400/40 dark:text-blue-200",
  indigo: "bg-indigo-400/20 text-indigo-700 dark:bg-indigo-400/40 dark:text-indigo-200",
  violet: "bg-violet-400/20 text-violet-700 dark:bg-violet-400/40 dark:text-violet-200",
  purple: "bg-purple-400/20 text-purple-700 dark:bg-purple-400/40 dark:text-purple-200",
  rose: "bg-rose-400/20 text-rose-700 dark:bg-rose-400/40 dark:text-rose-200",
};

/** Solid fill for progress bars: <flux:progress color="…">. */
export const BAR: Record<Color, string> = {
  zinc: "bg-neutral-800 dark:bg-white",
  red: "bg-red-500",
  orange: "bg-orange-500",
  amber: "bg-amber-500",
  yellow: "bg-yellow-500",
  green: "bg-green-500",
  emerald: "bg-emerald-500",
  teal: "bg-teal-500",
  cyan: "bg-cyan-500",
  sky: "bg-sky-500",
  blue: "bg-blue-500",
  indigo: "bg-indigo-500",
  violet: "bg-violet-500",
  purple: "bg-purple-500",
  rose: "bg-rose-500",
};

/** Bordered box with matching text: <flux:callout color="…">. Only the colours callouts use. */
export const CALLOUT = {
  zinc: "border-border bg-card text-foreground *:data-[slot=alert-description]:text-muted-foreground",
  red: "border-red-200 bg-red-50 text-red-800 *:data-[slot=alert-description]:text-red-700 dark:border-red-400/30 dark:bg-red-400/15 dark:text-red-200 dark:*:data-[slot=alert-description]:text-red-200/80",
  orange: "border-orange-200 bg-orange-50 text-orange-800 *:data-[slot=alert-description]:text-orange-700 dark:border-orange-400/30 dark:bg-orange-400/15 dark:text-orange-200 dark:*:data-[slot=alert-description]:text-orange-200/80",
  amber: "border-amber-200 bg-amber-50 text-amber-800 *:data-[slot=alert-description]:text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-200 dark:*:data-[slot=alert-description]:text-amber-200/80",
  green: "border-green-200 bg-green-50 text-green-800 *:data-[slot=alert-description]:text-green-700 dark:border-green-400/30 dark:bg-green-400/15 dark:text-green-200 dark:*:data-[slot=alert-description]:text-green-200/80",
} satisfies Partial<Record<Color, string>>;

export type CalloutColor = keyof typeof CALLOUT;
