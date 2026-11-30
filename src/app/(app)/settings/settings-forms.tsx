"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useActionState, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";
import { FormField, Notice, SwitchField } from "@/components/app-ui";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { emptyFormState } from "@/lib/forms";
import { FONT_SIZES } from "@/lib/preferences";
import { cn } from "@/lib/utils";
import { updateFontSize, updateNotifications, updateProfile } from "./actions";

const SECTIONS = [
  { href: "/settings/profile", label: "Profile" },
  { href: "/settings/notifications", label: "Notifications" },
  { href: "/settings/appearance", label: "Appearance" },
];

/** The settings menu on the left (Laravel's <x-settings.layout> navlist). */
export function SettingsNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Settings" className="flex gap-1 md:w-52 md:shrink-0 md:flex-col">
      {SECTIONS.map((section) => (
        <Link
          key={section.href}
          href={section.href}
          aria-current={pathname === section.href ? "page" : undefined}
          className={cn(
            "rounded-md px-3 py-2 text-sm font-medium transition-colors",
            pathname === section.href ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
          )}
        >
          {section.label}
        </Link>
      ))}
    </nav>
  );
}

export function ProfileForm({ name, email }: { name: string; email: string }) {
  const [state, formAction] = useActionState(updateProfile, emptyFormState);

  return (
    <form action={formAction} className="flex flex-col gap-6">
      {state.success && <Notice>{state.success}</Notice>}
      {state.message && <Notice tone="error">{state.message}</Notice>}

      <FormField label="Name" error={state.errors.name}>
        <Input name="name" required maxLength={255} autoComplete="name" defaultValue={state.values.name ?? name} aria-invalid={Boolean(state.errors.name)} />
      </FormField>

      <FormField label="Email" hint="Your sign-in address. Ask an administrator to change it.">
        <Input value={email} readOnly disabled />
      </FormField>

      <div className="flex flex-wrap items-center gap-4">
        <SubmitButton>Save</SubmitButton>
        <Link href="/reset-password" className="text-sm font-medium underline-offset-4 hover:underline">
          Change password
        </Link>
      </div>
    </form>
  );
}

export function NotificationsForm({ email, types, muted }: { email: string; types: { value: string; label: string; description: string }[]; muted: string[] }) {
  const [state, formAction] = useActionState(updateNotifications, emptyFormState);

  return (
    <form action={formAction} className="flex flex-col gap-6">
      {state.success && <Notice>{state.success}</Notice>}
      {state.message && <Notice tone="error">{state.message}</Notice>}

      <div>
        <h3 className="text-sm font-medium">Email</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Choose which emails are sent to {email}. Sign-in and password emails are always sent.
        </p>
      </div>

      {/* Keyed on the saved state so the switches show what is stored after saving. */}
      <div key={muted.join(",")} className="flex flex-col gap-5">
        {types.map((type) => (
          <SwitchField key={type.value} id={`email-${type.value}`} name={type.value} label={type.label} hint={type.description} defaultChecked={!muted.includes(type.value)} />
        ))}
      </div>

      <div>
        <SubmitButton>Save</SubmitButton>
      </div>
    </form>
  );
}

/** Light / dark / system is kept on this device (next-themes); the text size is saved to the account. */
export function AppearanceForm({ fontSize }: { fontSize: string }) {
  const { theme, setTheme } = useTheme();
  // The theme is only known in the browser; until then no option is shown as chosen.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [state, formAction] = useActionState(updateFontSize, emptyFormState);
  const themes = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ];

  return (
    <div className="flex flex-col gap-8">
      <section>
        <h3 className="text-sm font-medium">Theme</h3>
        <p className="mt-1 text-sm text-muted-foreground">Saved on this device.</p>
        <Segmented
          name="theme"
          label="Theme"
          value={mounted ? (theme ?? "system") : ""}
          onChange={setTheme}
          options={themes.map((option) => ({
            value: option.value,
            label: (
              <>
                <option.icon className="size-4" /> {option.label}
              </>
            ),
          }))}
        />
      </section>

      <form action={formAction} className="flex flex-col gap-4 border-t pt-8">
        <div>
          <h3 className="text-sm font-medium">Text size</h3>
          <p className="mt-1 text-sm text-muted-foreground">Make text and controls smaller or larger. Saved to your account, so it follows you to every device.</p>
        </div>
        {state.success && <Notice>{state.success}</Notice>}
        {state.message && <Notice tone="error">{state.message}</Notice>}
        <Segmented
          key={fontSize}
          name="font_size"
          label="Text size"
          defaultValue={fontSize}
          options={FONT_SIZES.map((size) => ({ value: size.value, label: size.label }))}
        />
        <div>
          <SubmitButton>Save</SubmitButton>
        </div>
      </form>
    </div>
  );
}

/** A row of radio buttons styled as one segmented control (Flux's variant="segmented"). */
function Segmented({
  name,
  label,
  options,
  value,
  defaultValue,
  onChange,
}: {
  name: string;
  label: string;
  options: { value: string; label: React.ReactNode }[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="mt-4 inline-flex flex-wrap rounded-lg bg-muted p-1">
      {options.map((option) => (
        <label
          key={option.value}
          className="flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors has-checked:bg-background has-checked:text-foreground has-checked:shadow-sm has-focus-visible:ring-2 has-focus-visible:ring-ring"
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            className="sr-only"
            {...(value !== undefined ? { checked: value === option.value, onChange: () => onChange?.(option.value) } : { defaultChecked: defaultValue === option.value })}
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}
