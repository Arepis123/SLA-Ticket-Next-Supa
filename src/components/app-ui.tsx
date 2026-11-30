import Link from "next/link";
import { ChevronLeft, ChevronRight, CircleCheck, CircleX, type LucideIcon } from "lucide-react";
import { Fragment, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { BAR, CALLOUT, TONE, type CalloutColor, type Color } from "@/lib/colors";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { Table, TableCell, TableRow } from "@/components/ui/table";

/*
 * The app's own building blocks, each standing in for a Flux component the
 * Laravel views use (named in each comment). They are put together from the
 * shadcn/ui primitives in components/ui, which are plain files we own.
 */

/** <flux:heading size="xl"> + <flux:text>, with optional <flux:breadcrumbs> above and buttons on the right. */
export function PageHeader({
  title,
  description,
  actions,
  breadcrumbs,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  breadcrumbs?: { label: string; href?: string }[];
}) {
  return (
    <div>
      {breadcrumbs && (
        <Breadcrumb className="mb-2">
          <BreadcrumbList>
            {breadcrumbs.map((crumb, index) => (
              // The separator is its own <li>, so it sits beside the item, not in it.
              <Fragment key={crumb.label}>
                {index > 0 && <BreadcrumbSeparator />}
                <BreadcrumbItem>
                  {crumb.href ? (
                    <BreadcrumbLink asChild>
                      <Link href={crumb.href}>{crumb.label}</Link>
                    </BreadcrumbLink>
                  ) : (
                    <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                  )}
                </BreadcrumbItem>
              </Fragment>
            ))}
          </BreadcrumbList>
        </Breadcrumb>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-medium break-words">{title}</h1>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

/** <flux:heading size="lg">: a card or section title. */
export function SectionHeading({ className, ...props }: ComponentProps<"h2">) {
  return <h2 className={cn("text-base font-medium", className)} {...props} />;
}

/** <flux:callout color="…" icon="…">: a coloured message box, optionally with buttons. */
export function Callout({
  color = "zinc",
  icon: Icon,
  title,
  actions,
  children,
  className,
}: {
  color?: CalloutColor;
  icon?: LucideIcon;
  title?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <Alert role="status" className={cn("px-4 py-3", CALLOUT[color], className)}>
      {Icon && <Icon />}
      {title && <AlertTitle>{title}</AlertTitle>}
      {children && <AlertDescription className={cn(!title && "text-inherit!")}>{children}</AlertDescription>}
      {actions && <div className="col-start-2 mt-3 flex flex-wrap gap-2">{actions}</div>}
    </Alert>
  );
}

/** A one-line message, e.g. after saving (Flux shows these as toasts). */
export function Notice({ tone = "success", children }: { tone?: "success" | "error"; children: ReactNode }) {
  return (
    <Callout color={tone === "success" ? "green" : "red"} icon={tone === "success" ? CircleCheck : CircleX}>
      {children}
    </Callout>
  );
}

/** <flux:badge color="…" size="sm">. */
export function ColorBadge({
  color = "zinc",
  icon: Icon,
  outline = false,
  className,
  children,
}: {
  color?: Color;
  icon?: LucideIcon;
  outline?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Badge variant={outline ? "outline" : "default"} className={cn(!outline && TONE[color], outline && color === "red" && "border-red-400/60 text-red-700 dark:text-red-300", className)}>
      {Icon && <Icon data-icon="inline-start" />}
      {children}
    </Badge>
  );
}

/** A label, its control, an optional hint and the field's first validation error (<flux:input :label …>). */
export function FormField({
  label,
  error,
  hint,
  hideLabel = false,
  badge,
  className,
  children,
}: {
  label: string;
  error?: string[];
  hint?: ReactNode;
  /** Keep the label for screen readers only, e.g. inside a table with column headings. */
  hideLabel?: boolean;
  /** A small tag beside the label, like Flux's :badge="__('Optional')". */
  badge?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    // A <label> around the control links the two without needing ids.
    <label data-slot="field" className={cn("flex w-full flex-col gap-2", className)}>
      <span className={cn("flex items-center gap-2 text-sm leading-snug font-medium", hideLabel && "sr-only")}>
        {label}
        {badge && <span className="rounded-sm bg-muted px-1.5 py-0.5 text-xs font-normal text-muted-foreground">{badge}</span>}
      </span>
      {children}
      {hint && !error && <span className="text-sm text-muted-foreground">{hint}</span>}
      {error && (
        <span role="alert" className="text-sm text-destructive">
          {error[0]}
        </span>
      )}
    </label>
  );
}

/** <flux:checkbox :label :description>. Submits "on" when ticked, like a native checkbox. */
export function CheckboxField({
  label,
  hint,
  id,
  ...props
}: ComponentProps<typeof Checkbox> & { label: string; hint?: ReactNode; id: string }) {
  return (
    <Field orientation="horizontal">
      <Checkbox id={id} {...props} />
      <FieldContent>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {hint && <FieldDescription>{hint}</FieldDescription>}
      </FieldContent>
    </Field>
  );
}

/** <flux:switch :label :description>. Submits "on" when switched on. */
export function SwitchField({
  label,
  hint,
  id,
  ...props
}: ComponentProps<typeof Switch> & { label: string; hint?: ReactNode; id: string }) {
  return (
    <Field orientation="horizontal">
      <Switch id={id} {...props} />
      <FieldContent>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {hint && <FieldDescription>{hint}</FieldDescription>}
      </FieldContent>
    </Field>
  );
}

/** "Farid Rahman" -> "FR", like User::initials(). */
export function initials(name: string | null | undefined): string {
  return (name ?? "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("");
}

/** <flux:avatar :name :initials>. */
export function UserAvatar({
  name,
  color,
  size = "default",
  className,
}: {
  name: string | null | undefined;
  color?: Color;
  size?: "default" | "sm" | "lg";
  className?: string;
}) {
  return (
    <Avatar size={size} className={cn("rounded-lg after:rounded-lg", className)}>
      <AvatarFallback className={cn("rounded-lg text-xs font-medium", color && TONE[color])}>{initials(name)}</AvatarFallback>
    </Avatar>
  );
}

/** <flux:avatar :icon :color>: a tinted square with an icon in it. */
export function IconAvatar({ icon: Icon, color = "zinc" }: { icon: LucideIcon; color?: Color }) {
  return (
    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", TONE[color])}>
      <Icon className="size-4" />
    </span>
  );
}

/** One dashboard figure: label, big number, optional hint and link (the stat <flux:card size="sm">). */
export function StatCard({
  label,
  value,
  hint,
  href,
  icon,
  color,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  href?: string;
  icon: LucideIcon;
  color?: Color;
}) {
  return (
    <Card size="sm" className="flex-row items-center justify-between gap-3 px-4">
      <div className="min-w-0">
        <div className="truncate text-sm text-muted-foreground">{label}</div>
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-base font-medium tabular-nums">
            {href ? (
              <Link href={href} className="hover:underline">
                {value}
              </Link>
            ) : (
              value
            )}
          </span>
          {hint && <span className="truncate text-sm text-muted-foreground">{hint}</span>}
        </div>
      </div>
      <IconAvatar icon={icon} color={color} />
    </Card>
  );
}

/** <flux:progress :color>: a thin bar, value 0–100. */
export function ColorProgress({ value, color = "zinc", label }: { value: number; color?: Color; label?: string }) {
  const clamped = Math.max(0, Math.min(100, value));

  return (
    <div
      className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div className={cn("h-full rounded-full transition-all", BAR[color])} style={{ width: `${clamped}%` }} />
    </div>
  );
}

/** The x-bar-list component: label, count and a bar scaled to the largest count. */
export function BarList({
  items,
  empty = "No data yet.",
}: {
  items: { label: string; value: number; color?: Color; href?: string }[];
  empty?: string;
}) {
  if (!items.length) {
    return <p className="text-sm text-muted-foreground">{empty}</p>;
  }

  const max = Math.max(1, ...items.map((item) => item.value));

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={item.label}>
          <div className="mb-1 flex items-center justify-between gap-2 text-sm">
            {item.href ? (
              <Link href={item.href} className="truncate text-muted-foreground hover:text-foreground hover:underline">
                {item.label}
              </Link>
            ) : (
              <span className="truncate text-muted-foreground">{item.label}</span>
            )}
            <span className="font-medium tabular-nums">{item.value}</span>
          </div>
          <ColorProgress value={(item.value / max) * 100} color={item.color} />
        </div>
      ))}
    </div>
  );
}

/** <flux:card class="p-0!"> around a <flux:table>: the table runs edge to edge. */
export function TableCard({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <Card className="gap-0 py-0">
      <Table className="[&_td:first-child]:pl-4 [&_td:last-child]:pr-4 [&_th:first-child]:pl-4 [&_th:last-child]:pr-4">{children}</Table>
      {footer}
    </Card>
  );
}

/** The single row shown when a table has nothing in it. */
export function EmptyRow({ colSpan, icon: Icon, children }: { colSpan: number; icon?: LucideIcon; children: ReactNode }) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={colSpan} className="py-12 text-center whitespace-normal text-muted-foreground">
        {Icon && <Icon className="mx-auto mb-2 size-8 text-muted-foreground/70" />}
        {children}
      </TableCell>
    </TableRow>
  );
}

/** <flux:pagination>: "Showing 1 to 15 of 42 results" with previous / next, keeping the filters in the URL. */
export function Pagination({
  page,
  pageSize,
  total,
  params,
}: {
  page: number;
  pageSize: number;
  total: number;
  params: Record<string, string | undefined>;
}) {
  const pageCount = Math.ceil(total / pageSize);

  if (pageCount <= 1) {
    return null;
  }

  const href = (target: number) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value) query.set(key, value);
    }
    if (target > 1) query.set("page", String(target));
    return `?${query.toString()}`;
  };

  return (
    <nav className="flex items-center justify-between gap-4 border-t px-4 py-3 text-sm" aria-label="Pagination">
      <span className="text-muted-foreground">
        Showing <span className="font-medium text-foreground">{(page - 1) * pageSize + 1}</span> to{" "}
        <span className="font-medium text-foreground">{Math.min(page * pageSize, total)}</span> of{" "}
        <span className="font-medium text-foreground">{total}</span> results
      </span>
      <div className="flex items-center gap-1">
        {page > 1 ? (
          <Button variant="ghost" size="icon-sm" asChild>
            <Link href={href(page - 1)} aria-label="Previous page">
              <ChevronLeft />
            </Link>
          </Button>
        ) : (
          <Button variant="ghost" size="icon-sm" disabled aria-label="Previous page">
            <ChevronLeft />
          </Button>
        )}
        <span className="px-2 tabular-nums">
          {page} / {pageCount}
        </span>
        {page < pageCount ? (
          <Button variant="ghost" size="icon-sm" asChild>
            <Link href={href(page + 1)} aria-label="Next page">
              <ChevronRight />
            </Link>
          </Button>
        ) : (
          <Button variant="ghost" size="icon-sm" disabled aria-label="Next page">
            <ChevronRight />
          </Button>
        )}
      </div>
    </nav>
  );
}

/** Label on the left, value on the right: the ticket "Details" card rows. */
export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

/** A red-edged card for irreversible actions, under an edit form. */
export function DangerZone({ title, description, children }: { title: string; description: ReactNode; children: ReactNode }) {
  return (
    <Card className="ring-destructive/30">
      <div className="flex flex-wrap items-center justify-between gap-4 px-4">
        <div>
          <SectionHeading>{title}</SectionHeading>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
        {children}
      </div>
    </Card>
  );
}
