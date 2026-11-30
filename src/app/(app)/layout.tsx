import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { AppSidebar, MobileHeader } from "@/components/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { getCurrentUser } from "@/lib/auth";
import { fontScale } from "@/lib/preferences";

/**
 * Layout for every logged-in page. "(app)" is a route group: the brackets
 * keep it out of the URL, so (app)/dashboard/page.tsx is served at /dashboard.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();

  // The sidebar remembers being collapsed in a cookie; reading it here means
  // the first HTML already has the right width, with no jump on load.
  const sidebarOpen = (await cookies()).get("sidebar_state")?.value !== "false";

  const sidebarUser = { name: user.name, email: user.email, role: user.role, isClientAdmin: user.isClientAdmin };

  const scale = fontScale(user.fontSize);

  return (
    <SidebarProvider defaultOpen={sidebarOpen}>
      {/* Text size from Settings -> Appearance. A plain <style> (no href) stays where it is
          rendered, so React updates or removes it when the setting changes. It arrives with
          the page's HTML, so there is no flash of the default size. */}
      {scale !== "100%" && <style>{`html { font-size: ${scale}; }`}</style>}
      <AppSidebar user={sidebarUser} />
      {/* min-w-0 lets wide tables scroll inside their card instead of widening the page. */}
      <SidebarInset className="min-w-0">
        <MobileHeader user={sidebarUser} />
        <main className="flex w-full min-w-0 flex-1 flex-col gap-6 p-6 lg:p-8">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
