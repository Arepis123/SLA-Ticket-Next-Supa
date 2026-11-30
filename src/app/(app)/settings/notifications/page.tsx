import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { EMAIL_TYPES } from "@/lib/preferences";
import { NotificationsForm } from "../settings-forms";
import { SettingsSection } from "../settings-section";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationSettingsPage() {
  const user = await getCurrentUser();
  // Only the emails this role can ever receive.
  const types = EMAIL_TYPES.filter((type) => type.reaches(user)).map(({ value, label, description }) => ({ value, label, description }));

  return (
    <SettingsSection title="Notifications" description="Choose how you hear about ticket updates.">
      <NotificationsForm email={user.email} types={types} muted={user.mutedEmails} />
    </SettingsSection>
  );
}
