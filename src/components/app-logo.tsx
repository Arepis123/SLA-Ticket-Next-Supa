import type { ComponentProps } from "react";

export const APP_NAME = "FixWatch";

/** The FixWatch mark: a wristwatch whose hands form a checkmark. Same SVG as the Laravel app. */
export function AppLogoIcon(props: ComponentProps<"svg">) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" fill="none" aria-hidden {...props}>
      <rect x="14" y="1" width="12" height="7" rx="2" fill="currentColor" />
      <rect x="14" y="32" width="12" height="7" rx="2" fill="currentColor" />
      <rect x="34" y="17.5" width="4" height="5" rx="1.25" fill="currentColor" />
      <circle cx="20" cy="20" r="13" fill="none" stroke="currentColor" strokeWidth="3.25" />
      <path d="M13.75 20.5 18.25 25 26.5 15" fill="none" stroke="currentColor" strokeWidth="3.25" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The icon in a dark rounded square, as in the sidebar header. */
export function AppLogoBadge() {
  return (
    <span className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
      <AppLogoIcon className="size-5" />
    </span>
  );
}
