import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Mail } from "lucide-react";
import { Notice, PageHeader, SectionHeading } from "@/components/app-ui";
import { SubmitButton } from "@/components/submit-button";
import { Card, CardContent } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { sendUserResetLink } from "../actions";
import { UserForm } from "../user-form";

export const metadata: Metadata = { title: "Edit user" };

export default async function EditUserPage({ params, searchParams }: PageProps<"/admin/users/[id]">) {
  const { id } = await params;
  const { link } = await searchParams;
  const currentUser = await getCurrentUser();

  const supabase = await createClient();
  const [{ data: user }, { data: companies }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", id).maybeSingle(),
    supabase.from("companies").select("id, name").order("name"),
  ]);

  if (!user) {
    notFound();
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <PageHeader breadcrumbs={[{ label: "Users", href: "/admin/users" }, { label: user.name }]} title="Edit user" description={user.email} />

      {link === "sent" && <Notice>A password reset link has been emailed to {user.email}.</Notice>}
      {link === "failed" && <Notice tone="error">The email could not be sent. Wait a minute and try again.</Notice>}

      <UserForm user={user} companies={companies ?? []} isSelf={user.id === currentUser.id} />

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <SectionHeading>Password reset link</SectionHeading>
            <p className="mt-1 text-sm text-muted-foreground">
              {user.is_active
                ? `Emails ${user.email} a link to choose a new password. Their current password keeps working until they do.`
                : "Activate the user first."}
            </p>
          </div>
          <form action={sendUserResetLink.bind(null, user.id)}>
            <SubmitButton variant="outline" pendingText="Sending…" disabled={!user.is_active}>
              <Mail data-icon="inline-start" /> Send password reset link
            </SubmitButton>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
