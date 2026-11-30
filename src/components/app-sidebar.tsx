"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import {
  BookOpen,
  Building2,
  ChartColumn,
  ChevronsUpDown,
  CirclePlus,
  Clock,
  House,
  KeyRound,
  LayoutGrid,
  ListChecks,
  LogOut,
  Monitor,
  Moon,
  Settings,
  Sun,
  SunMoon,
  Ticket,
  Users,
  type LucideIcon,
} from "lucide-react";
import { logout } from "@/app/login/actions";
import { APP_NAME, AppLogoBadge } from "@/components/app-logo";
import { UserAvatar } from "@/components/app-ui";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";

export type SidebarUser = {
  name: string;
  email: string;
  role: "admin" | "internal" | "client";
  isClientAdmin: boolean;
};

/** `tour`: the data-tour name a guided tour can point at. */
type NavItem = { href: string; label: string; icon: LucideIcon; exact?: boolean; tour?: string };

/**
 * The left-hand navigation, like the Laravel <flux:sidebar>: "Support" for
 * everyone, "Administration" for admins, the user menu at the bottom. It can
 * collapse to icons (the choice is kept in a cookie) and becomes a slide-out
 * sheet on phones.
 *
 * Hiding links is only for tidiness; every page checks the role itself.
 */
export function AppSidebar({ user }: { user: SidebarUser }) {
  const support: NavItem[] = [
    { href: "/dashboard", label: "Dashboard", icon: House },
    {
      href: "/tickets",
      label: user.isClientAdmin ? "Company Tickets" : user.role === "client" ? "My Tickets" : "Tickets",
      icon: Ticket,
      tour: "nav-tickets",
    },
    ...(user.role === "client" ? [{ href: "/tickets/new", label: "Report a Bug", icon: CirclePlus, exact: true }] : []),
    { href: "/manual", label: "User Manual", icon: BookOpen, tour: "nav-manual" },
  ];

  const administration: NavItem[] = [
    { href: "/admin/companies", label: "Clients", icon: Building2 },
    { href: "/admin/systems", label: "Systems", icon: LayoutGrid },
    { href: "/admin/users", label: "Users", icon: Users },
    { href: "/admin/reports", label: "Reports", icon: ChartColumn },
    { href: "/admin/sla", label: "SLA Settings", icon: Clock },
    { href: "/admin/jobs", label: "Scheduled Jobs", icon: ListChecks },
  ];

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex items-center justify-between gap-2">
          <SidebarMenu className="group-data-[collapsible=icon]:hidden">
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" asChild>
                <Link href="/dashboard">
                  <AppLogoBadge />
                  <span className="truncate font-semibold">{APP_NAME}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
          <SidebarTrigger data-tour="nav-toggle" className="hidden md:inline-flex group-data-[collapsible=icon]:mx-auto" />
        </div>
      </SidebarHeader>

      <SidebarContent>
        <NavGroup label="Support" items={support} />
        {user.role === "admin" && <NavGroup label="Administration" items={administration} />}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <UserMenu user={user} side="right">
              <SidebarMenuButton size="lg" data-tour="user-menu" className="data-[state=open]:bg-sidebar-accent">
                <UserAvatar name={user.name} />
                <span className="truncate font-medium">{user.name}</span>
                <ChevronsUpDown className="ml-auto" />
              </SidebarMenuButton>
            </UserMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

function NavGroup({ label, items }: { label: string; items: NavItem[] }) {
  const pathname = usePathname();
  const { isMobile, setOpenMobile } = useSidebar();

  // /tickets is active on /tickets/ABC-1 too, but not on /tickets/new, which has its own item.
  const isActive = (item: NavItem) =>
    item.exact
      ? pathname === item.href
      : (pathname === item.href || pathname.startsWith(`${item.href}/`)) &&
        !items.some((other) => other !== item && other.exact && pathname === other.href);

  return (
    <SidebarGroup>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarMenu>
        {items.map((item) => (
          <SidebarMenuItem key={item.href}>
            <SidebarMenuButton asChild isActive={isActive(item)} tooltip={item.label}>
              <Link href={item.href} data-tour={item.tour} onClick={() => isMobile && setOpenMobile(false)}>
                <item.icon />
                <span>{item.label}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  );
}

const ROLE_LABELS = { admin: "Admin", internal: "Internal staff", client: "Client" } as const;

/** The profile dropdown: who is logged in, password, appearance and log out. */
export function UserMenu({
  user,
  side = "bottom",
  children,
}: {
  user: SidebarUser;
  side?: "right" | "bottom";
  children: React.ReactNode;
}) {
  const { theme, setTheme } = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent side={side} align="end" sideOffset={4} className="min-w-60">
        <DropdownMenuLabel className="p-0 font-normal">
          <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
            <UserAvatar name={user.name} />
            <div className="grid flex-1 leading-tight">
              <span className="truncate font-medium text-foreground">{user.name}</span>
              <span className="truncate text-xs text-muted-foreground">
                {user.email} · {user.isClientAdmin ? "Client admin" : ROLE_LABELS[user.role]}
              </span>
            </div>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <Link href="/settings">
              <Settings />
              Settings
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/reset-password">
              <KeyRound />
              Change password
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <SunMoon />
              Appearance
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
                <DropdownMenuRadioItem value="light">
                  <Sun />
                  Light
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="dark">
                  <Moon />
                  Dark
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="system">
                  <Monitor />
                  System
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {/* A form whose action is a Server Action: logs out even before JavaScript loads. */}
        <form action={logout}>
          <DropdownMenuItem asChild>
            <button type="submit" className="w-full">
              <LogOut />
              Log out
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The bar above the page on phones: menu button on the left, profile on the right (<flux:header class="lg:hidden">). */
export function MobileHeader({ user }: { user: SidebarUser }) {
  return (
    <header className="flex h-14 items-center justify-between gap-2 border-b px-4 md:hidden">
      <SidebarTrigger data-tour="nav-toggle" />
      <UserMenu user={user}>
        <button type="button" data-tour="user-menu-mobile" className="flex items-center gap-1 rounded-lg p-1 hover:bg-muted" aria-label="Account menu">
          <UserAvatar name={user.name} />
        </button>
      </UserMenu>
    </header>
  );
}
