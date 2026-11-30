import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { ProfileForm } from "../settings-forms";
import { SettingsSection } from "../settings-section";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfileSettingsPage() {
  const user = await getCurrentUser();

  return (
    <SettingsSection title="Profile" description="Update your name.">
      <ProfileForm name={user.name} email={user.email} />
    </SettingsSection>
  );
}
