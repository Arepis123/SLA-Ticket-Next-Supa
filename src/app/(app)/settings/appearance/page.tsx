import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { AppearanceForm } from "../settings-forms";
import { SettingsSection } from "../settings-section";

export const metadata: Metadata = { title: "Appearance" };

export default async function AppearanceSettingsPage() {
  const user = await getCurrentUser();

  return (
    <SettingsSection title="Appearance" description="Update the appearance settings for your account.">
      <AppearanceForm fontSize={user.fontSize} />
    </SettingsSection>
  );
}
