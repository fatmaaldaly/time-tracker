import { APP_TIME_ZONE } from "@time-tracker/shared";
import {
  CalendarRangeIcon,
  ChartColumnBigIcon,
  ClipboardCheckIcon,
  LayoutGridIcon,
  LogOutIcon,
  TimerIcon,
  type LucideIcon,
} from "lucide-react";
import { NavLink, Outlet, useLocation } from "react-router";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { usePendingCount } from "@/hooks/use-api.ts";
import { useNow } from "@/hooks/use-now.ts";
import { cairoDate, formatLongDay, formatTime, initials } from "@/lib/format.ts";
import { useAuth, useProfile } from "@/providers/auth-provider.tsx";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Overview", icon: LayoutGridIcon },
  { to: "/entries", label: "Time entries", icon: ClipboardCheckIcon },
  { to: "/shifts", label: "Shifts", icon: CalendarRangeIcon },
  { to: "/reports", label: "Reports", icon: ChartColumnBigIcon },
];

/** Wide screens start with the full sidebar; tablets with the icon rail. */
const startsOpen = typeof window === "undefined" || window.matchMedia("(min-width: 1280px)").matches;

export function AppShell() {
  return (
    <SidebarProvider defaultOpen={startsOpen}>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <TopBar />
        <main className="mx-auto w-full max-w-350 flex-1 px-4 pt-6 pb-12 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}

function AppSidebar() {
  const profile = useProfile();
  const { signOut } = useAuth();
  const { setOpenMobile } = useSidebar();
  const location = useLocation();
  const pending = usePendingCount();

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="px-3 pt-4 pb-2">
        <div className="flex items-center gap-2.5 overflow-hidden group-data-[collapsible=icon]:justify-center">
          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
            <TimerIcon className="size-4.5" aria-hidden />
          </span>
          <span className="truncate font-heading text-xl leading-none font-semibold text-white group-data-[collapsible=icon]:hidden">
            Time Tracker
          </span>
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {NAV_ITEMS.map((item) => {
                const active = item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to);
                const count = item.to === "/entries" ? pending.data : undefined;
                return (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton asChild isActive={active} tooltip={item.label} className="h-10 text-[15px]">
                      <NavLink to={item.to} end={item.to === "/"} onClick={() => setOpenMobile(false)}>
                        <item.icon />
                        <span>{item.label}</span>
                      </NavLink>
                    </SidebarMenuButton>
                    {count !== undefined && count > 0 ? (
                      <SidebarMenuBadge
                        className="top-2.5! bg-white text-[11px] font-semibold text-sidebar! tabular-nums"
                        aria-label={`${count} waiting for approval`}
                      >
                        {count > 99 ? "99+" : count}
                      </SidebarMenuBadge>
                    ) : null}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-3">
        <div className="flex items-center gap-2 group-data-[collapsible=icon]:flex-col">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 group-data-[collapsible=icon]:hidden">
            <span
              className="grid size-8 shrink-0 place-items-center rounded-md bg-sidebar-accent font-display text-xs font-semibold text-white"
              aria-hidden
            >
              {initials(profile.name)}
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-medium text-white">{profile.name}</span>
              <span className="block truncate text-xs">{profile.role === "admin" ? "Admin" : "Manager"}</span>
            </span>
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => void signOut()}
                aria-label="Sign out"
                className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-white"
              >
                <LogOutIcon />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">Sign out</TooltipContent>
          </Tooltip>
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

/** Sidebar toggle, and the day and time in Cairo: every time on these pages is Cairo time. */
function TopBar() {
  const now = new Date(useNow(15_000));
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur sm:px-6 lg:px-8">
      <SidebarTrigger className="-ml-1.5" />
      <div className="ml-auto flex items-baseline gap-2 text-sm text-muted-foreground">
        <span className="hidden sm:inline">{formatLongDay(cairoDate(now))}</span>
        <span className="figures text-lg font-semibold text-foreground" title={`Time in ${APP_TIME_ZONE}`}>
          {formatTime(now.toISOString())}
        </span>
        <span className="text-xs">Cairo</span>
      </div>
    </header>
  );
}
