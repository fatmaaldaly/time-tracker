import { QueryClientProvider } from "@tanstack/react-query";
import { Loader2Icon, MapPinOffIcon } from "lucide-react";
import { useState } from "react";
import { createBrowserRouter, Link, Navigate, Outlet, RouterProvider, useLocation } from "react-router";
import { AppShell } from "@/components/app-shell.tsx";
import { EmptyState } from "@/components/states.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Toaster } from "@/components/ui/sonner.tsx";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import { createQueryClient } from "@/lib/query-client.ts";
import { LoginPage } from "@/pages/login.tsx";
import { AuthProvider, useAuth } from "@/providers/auth-provider.tsx";

/** Pages behind sign-in: managers and admins only (the provider signs anyone else out). */
function RequireManager() {
  const { state } = useAuth();
  const location = useLocation();
  if (state.status === "loading") {
    return (
      <div className="grid min-h-svh place-items-center" role="status" aria-label="Loading">
        <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (state.status === "signed-out") return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

function NotFoundPage() {
  return (
    <EmptyState
      icon={MapPinOffIcon}
      title="This page doesn't exist"
      className="py-24"
      action={
        <Button asChild variant="outline" size="sm">
          <Link to="/">Go to the overview</Link>
        </Button>
      }
    >
      Check the address, or pick a page from the sidebar.
    </EmptyState>
  );
}

const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  {
    element: <RequireManager />,
    children: [
      {
        element: <AppShell />,
        children: [
          // Each page loads on first visit, so sign-in doesn't wait for charts and tables.
          { index: true, lazy: async () => ({ Component: (await import("@/pages/overview.tsx")).OverviewPage }) },
          { path: "entries", lazy: async () => ({ Component: (await import("@/pages/entries.tsx")).EntriesPage }) },
          { path: "shifts", lazy: async () => ({ Component: (await import("@/pages/shifts.tsx")).ShiftsPage }) },
          { path: "reports", lazy: async () => ({ Component: (await import("@/pages/reports.tsx")).ReportsPage }) },
          { path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);

export function App() {
  const [queryClient] = useState(createQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider delayDuration={300}>
          <RouterProvider router={router} />
          <Toaster position="bottom-right" closeButton />
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
