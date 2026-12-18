import { zodResolver } from "@hookform/resolvers/zod";
import type { TimeEntry } from "@time-tracker/shared";
import { Loader2Icon } from "lucide-react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { useCorrectEntry } from "@/hooks/use-api.ts";
import { errorMessage } from "@/lib/api.ts";
import { correctionFormSchema, keepSeconds, type CorrectionBody, type CorrectionForm } from "@/lib/correction.ts";
import { cairoDate, formatLongDay, toCairoParts } from "@/lib/format.ts";


function defaults(entry: TimeEntry): CorrectionForm {
  const clockIn = toCairoParts(entry.clockIn);
  // An open entry is usually one someone forgot to close: start from the shift end, or now.
  const clockOutIso = entry.clockOut ?? (entry.shift?.plannedEnd && Date.parse(entry.shift.plannedEnd) < Date.now() ? entry.shift.plannedEnd : new Date().toISOString());
  const clockOut = toCairoParts(clockOutIso);
  return {
    clockInDate: clockIn.date,
    clockInTime: clockIn.time,
    clockOutDate: clockOut.date,
    clockOutTime: clockOut.time,
    note: "",
  };
}

export function CorrectEntryDialog({ entry, onClose }: { entry: TimeEntry | null; onClose: () => void }) {
  const correct = useCorrectEntry();
  const form = useForm<CorrectionForm, unknown, CorrectionBody>({
    resolver: zodResolver(correctionFormSchema),
    defaultValues: entry ? defaults(entry) : undefined,
  });

  useEffect(() => {
    if (entry) form.reset(defaults(entry));
  }, [entry, form]);

  const { errors } = form.formState;
  const name = entry?.employee?.name ?? "this employee";

  const onSubmit = form.handleSubmit((values) => {
    if (!entry) return;
    const body = {
      ...values,
      clockIn: keepSeconds(values.clockIn, entry.clockIn),
      clockOut: keepSeconds(values.clockOut, entry.clockOut),
    };
    correct.mutate(
      { entryId: entry.id, body },
      {
        onSuccess: () => {
          toast.success(`Corrected ${name}'s entry. It now waits for approval.`);
          onClose();
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  });

  return (
    <Dialog open={entry !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-heading text-2xl">Correct times</DialogTitle>
          <DialogDescription>
            {entry ? (
              <>
                {name}, {formatLongDay(cairoDate(entry.clockIn))}.{" "}
                {entry.clockOut === null ? "Still clocked in: saving closes the entry." : "Times are Cairo time."}
              </>
            ) : null}
          </DialogDescription>
        </DialogHeader>

        <form id="correct-entry" onSubmit={onSubmit} noValidate>
          <FieldGroup className="gap-5">
            <DateTimeField
              label="Clock-in"
              dateId="clock-in-date"
              timeId="clock-in-time"
              dateProps={form.register("clockInDate")}
              timeProps={form.register("clockInTime")}
              error={errors.clockInDate ?? errors.clockInTime}
            />
            <DateTimeField
              label="Clock-out"
              dateId="clock-out-date"
              timeId="clock-out-time"
              dateProps={form.register("clockOutDate")}
              timeProps={form.register("clockOutTime")}
              error={errors.clockOutDate ?? errors.clockOutTime}
            />
            <Field data-invalid={errors.note !== undefined}>
              <FieldLabel htmlFor="correction-note">Note</FieldLabel>
              <Textarea
                id="correction-note"
                rows={3}
                placeholder="For example: forgot to clock out, left at 17:00 per the shift lead"
                aria-invalid={errors.note !== undefined}
                {...form.register("note")}
              />
              <FieldDescription>The employee sees this note next to the corrected entry.</FieldDescription>
              <FieldError errors={[errors.note]} />
            </Field>
          </FieldGroup>
        </form>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="correct-entry" disabled={correct.isPending}>
            {correct.isPending ? <Loader2Icon className="animate-spin" data-icon="inline-start" /> : null}
            Save correction
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type Registered = ReturnType<ReturnType<typeof useForm<CorrectionForm, unknown, CorrectionBody>>["register"]>;

function DateTimeField({
  label,
  dateId,
  timeId,
  dateProps,
  timeProps,
  error,
}: {
  label: string;
  dateId: string;
  timeId: string;
  dateProps: Registered;
  timeProps: Registered;
  error: { message?: string } | undefined;
}) {
  return (
    <Field data-invalid={error !== undefined}>
      <FieldLabel htmlFor={dateId}>{label}</FieldLabel>
      <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-2">
        <Input id={dateId} type="date" aria-label={`${label} date`} aria-invalid={error !== undefined} {...dateProps} />
        <Input id={timeId} type="time" aria-label={`${label} time`} aria-invalid={error !== undefined} {...timeProps} />
      </div>
      <FieldError errors={[error]} />
    </Field>
  );
}
