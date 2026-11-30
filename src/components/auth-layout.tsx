import Link from "next/link";
import { BellRing, Bug, Clock, MessagesSquare } from "lucide-react";
import type { ReactNode } from "react";
import { APP_NAME, AppLogoIcon } from "@/components/app-logo";

const FEATURES = [
  { icon: Bug, label: "Report a fault against the system it affects" },
  { icon: Clock, label: "A response and resolution clock on every ticket" },
  { icon: BellRing, label: "Warned when time is running out, before a breach" },
  { icon: MessagesSquare, label: "Replies, work logs and files on one timeline" },
];

/** <x-auth-header>: centred title and subtitle above an auth form. */
export function AuthHeader({ title, description }: { title: string; description: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 text-center">
      <h1 className="text-2xl font-medium">{title}</h1>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

/** The logo on its own, linking home (shown above the form on small screens). */
function LogoLink({ className }: { className?: string }) {
  return (
    <Link href="/" className={`flex flex-col items-center gap-2 font-medium ${className ?? ""}`}>
      <AppLogoIcon className="size-9" />
      <span className="sr-only">{APP_NAME}</span>
    </Link>
  );
}

/** layouts/auth/simple: a narrow centred column with the logo on top. */
export function AuthSimple({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 p-6 md:p-10 dark:bg-linear-to-b dark:from-neutral-950 dark:to-neutral-900">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <LogoLink />
        {children}
      </div>
    </main>
  );
}

/** layouts/auth/split: what the system does on the left (large screens), the form on the right. */
export function AuthSplit({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-svh lg:grid-cols-5 dark:bg-linear-to-b dark:from-neutral-950 dark:to-neutral-900">
      <div className="relative hidden flex-col gap-10 overflow-hidden bg-neutral-100 p-8 lg:col-span-3 lg:flex xl:p-14 dark:bg-neutral-900">
        {/* Artwork and scrim both follow the theme; only one set is ever painted. Same images as the Laravel app. */}
        <div className="absolute inset-0 bg-[url(/images/background-4.jpeg)] bg-cover bg-center dark:hidden" aria-hidden />
        <div className="absolute inset-0 hidden bg-[url(/images/background-5.jpeg)] bg-cover bg-center dark:block" aria-hidden />
        <div className="absolute inset-0 dark:hidden" aria-hidden>
          <div className="absolute inset-0 bg-white/10" />
          <div className="absolute inset-0 bg-linear-to-r from-white/80 via-white/30 to-transparent" />
          <div className="absolute inset-0 bg-linear-to-t from-white/30 to-transparent" />
        </div>
        <div className="absolute inset-0 hidden dark:block" aria-hidden>
          <div className="absolute inset-0 bg-neutral-950/10" />
          <div className="absolute inset-0 bg-linear-to-r from-neutral-950/80 via-neutral-950/30 to-transparent" />
          <div className="absolute inset-0 bg-linear-to-t from-neutral-950/30 to-transparent" />
        </div>

        <Link href="/" className="relative flex items-center gap-3">
          <AppLogoIcon className="h-9 w-auto" />
          <span className="text-lg font-semibold">{APP_NAME}</span>
        </Link>

        <div className="relative flex flex-1 flex-col justify-center gap-6">
          <h2 className="text-3xl font-semibold tracking-tight text-balance xl:text-4xl">Bug reports with a deadline attached.</h2>
          <ul className="flex flex-col gap-3">
            {FEATURES.map((feature) => (
              <li key={feature.label} className="flex items-center gap-3">
                <feature.icon className="size-5 shrink-0 text-neutral-500 dark:text-white/60" />
                <span className="text-sm text-neutral-700 dark:text-white/80">{feature.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="flex flex-col justify-center p-6 md:p-10 lg:col-span-2">
        <div className="mx-auto flex w-full max-w-sm flex-col gap-6">
          <LogoLink className="lg:hidden" />
          {children}
        </div>
      </div>
    </main>
  );
}
