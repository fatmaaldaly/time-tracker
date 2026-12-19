import type { EntryStatus } from "@time-tracker/shared";
import { cn } from "@/lib/utils.ts";

/**
 * Same look as the mobile app's badge. Pending is neutral with a hollow dot (waiting, not a problem);
 * amber stays reserved for breaks.
 */
const styles: Record<EntryStatus, { label: string; className: string; dot: string }> = {
  pending: { label: "Pending", className: "bg-secondary text-muted-foreground", dot: "border border-current" },
  approved: { label: "Approved", className: "bg-working-soft text-working", dot: "bg-current" },
  corrected: { label: "Corrected", className: "bg-secondary text-foreground", dot: "bg-current" },
};

export function StatusBadge({ status, className }: { status: EntryStatus; className?: string }) {
  const style = styles[status];
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap",
        style.className,
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", style.dot)} aria-hidden />
      {style.label}
    </span>
  );
}
