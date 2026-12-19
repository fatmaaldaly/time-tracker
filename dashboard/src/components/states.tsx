import type { LucideIcon } from "lucide-react";
import { RotateCwIcon, TriangleAlertIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useRouteError } from "react-router";
import { Button } from "@/components/ui/button.tsx";
import { errorMessage } from "@/lib/api.ts";
import { cn } from "@/lib/utils.ts";

/** A request failed: say what happened and offer to try again. */
export function ErrorState({
  error,
  onRetry,
  className,
}: {
  error: unknown;
  onRetry: () => void;
  className?: string;
}) {
  return (
    <div role="alert" className={cn("flex flex-col items-center gap-3 px-6 py-12 text-center", className)}>
      <TriangleAlertIcon className="size-6 text-destructive" aria-hidden />
      <div className="space-y-1">
        <p className="font-medium">This didn't load</p>
        <p className="max-w-sm text-sm text-muted-foreground">{errorMessage(error)}</p>
      </div>
      <Button variant="outline" size="sm" onClick={onRetry}>
        <RotateCwIcon data-icon="inline-start" />
        Try again
      </Button>
    </div>
  );
}

/**
 * A page threw while rendering, or its code failed to download (usually after a new deploy). Reloading
 * fixes the second and often the first; the overview is always a safe place to go.
 */
export function RouteError() {
  const error = useRouteError();
  const stale = error instanceof Error && /dynamically imported module|module script failed|Loading chunk/i.test(error.message);
  const detail = stale
    ? "A newer version of the dashboard is available. Reload to get it."
    : error instanceof Error
      ? error.message
      : "Something unexpected happened.";

  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-6 py-24 text-center">
      <TriangleAlertIcon className="size-6 text-destructive" aria-hidden />
      <div className="space-y-1">
        <p className="font-medium">{stale ? "This page needs a reload" : "This page stopped working"}</p>
        <p className="max-w-md text-sm text-muted-foreground">{detail}</p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
          <RotateCwIcon data-icon="inline-start" />
          Reload page
        </Button>
        {/* A plain link, not router navigation: the router is in an error state. */}
        <Button asChild variant="ghost" size="sm">
          <a href="/">Go to the overview</a>
        </Button>
      </div>
    </div>
  );
}

/** Nothing to show yet: explain why and, where it helps, what to do next. */
export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-3 px-6 py-12 text-center", className)}>
      <Icon className="size-6 text-muted-foreground" aria-hidden />
      <div className="space-y-1">
        <p className="font-medium">{title}</p>
        {children ? <p className="max-w-sm text-sm text-muted-foreground">{children}</p> : null}
      </div>
      {action}
    </div>
  );
}
