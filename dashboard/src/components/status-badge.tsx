import type { EntryStatus } from "@time-tracker/shared";
import { cn } from "@/lib/utils.ts";

const styles: Record<EntryStatus, { label: string; className: string }> = {
  pending: { label: "Pending", className: "bg-break-soft text-break" },
  approved: { label: "Approved", className: "bg-working-soft text-working" },
  corrected: { label: "Corrected", className: "bg-secondary text-foreground" },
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
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {style.label}
    </span>
  );
}
