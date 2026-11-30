import type { ReactNode } from "react";
import { PageHeader } from "@/components/app-ui";
import { SettingsNav } from "./settings-forms";

/** Settings: a menu on the left, the chosen section on the right. Every section edits only the logged-in user. */
export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PageHeader title="Settings" description="Manage your profile and account settings." />
      <div className="flex flex-col gap-6 md:flex-row md:gap-10">
        <SettingsNav />
        <div className="w-full max-w-lg min-w-0">{children}</div>
      </div>
    </>
  );
}
