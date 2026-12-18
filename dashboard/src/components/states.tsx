import type { LucideIcon } from "lucide-react";
import { RotateCwIcon, TriangleAlertIcon } from "lucide-react";
import type { ReactNode } from "react";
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
