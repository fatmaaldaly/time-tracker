import { initials } from "@/lib/format.ts";
import { cn } from "@/lib/utils.ts";

/** Initials in a small square tile and the name next to it. */
export function Person({ name, className, detail }: { name: string; className?: string; detail?: string }) {
  return (
    <span className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <span
        className="grid size-7 shrink-0 place-items-center rounded-md bg-secondary font-display text-xs font-semibold text-foreground"
        aria-hidden
      >
        {initials(name)}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-medium">{name}</span>
        {detail ? <span className="block truncate text-xs text-muted-foreground">{detail}</span> : null}
      </span>
    </span>
  );
}
