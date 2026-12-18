import { zodResolver } from "@hookform/resolvers/zod";
import type { Employee, Shift } from "@time-tracker/shared";
import { BanIcon, Loader2Icon, RotateCcwIcon } from "lucide-react";
import { useEffect } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select.tsx";
import { useCreateShift, useUpdateShift } from "@/hooks/use-api.ts";
import { errorMessage } from "@/lib/api.ts";
import { cairoDate, formatLongDay, formatShortDay } from "@/lib/format.ts";
import { endsNextDay, shiftFormSchema, shiftToForm, type ShiftForm, type ShiftFormResult } from "@/lib/shift-form.ts";

/** Open with a new shift's starting values, or with an existing shift to edit it. */
export type ShiftDialogTarget = { mode: "create"; values: ShiftForm } | { mode: "edit"; shift: Shift };

export function ShiftDialog({
  target,
  employees,
  onClose,
}: {
  target: ShiftDialogTarget | null;
  employees: Employee[];
  onClose: () => void;
}) {
  const create = useCreateShift();
  const update = useUpdateShift();
  const form = useForm<ShiftForm, unknown, ShiftFormResult>({ resolver: zodResolver(shiftFormSchema) });

  useEffect(() => {
    if (target) form.reset(target.mode === "edit" ? shiftToForm(target.shift) : target.values);
  }, [target, form]);

  const [start, end, date] = useWatch({ control: form.control, name: ["start", "end", "date"] });
  const { errors } = form.formState;
  const editing = target?.mode === "edit" ? target.shift : null;
  const cancelled = editing?.cancelledAt != null;
  const busy = create.isPending || update.isPending;
  const nameOf = (userId: string) => employees.find((employee) => employee.id === userId)?.name ?? "the employee";

  const onSubmit = form.handleSubmit((values) => {
    if (editing) {
      update.mutate(
        {
          shiftId: editing.id,
          body: { plannedStart: values.plannedStart, plannedEnd: values.plannedEnd, location: values.location },
        },
        {
          onSuccess: () => {
            toast.success(`Saved ${nameOf(editing.userId)}'s shift`);
            onClose();
          },
          onError: (error) => toast.error(errorMessage(error)),
        },
      );
      return;
    }
    create.mutate(values, {
      onSuccess: (shift) => {
        toast.success(`Planned ${nameOf(shift.userId)} for ${formatShortDay(cairoDate(shift.plannedStart))}`);
        onClose();
      },
      onError: (error) => toast.error(errorMessage(error)),
    });
  });

  const toggleCancelled = () => {
    if (!editing) return;
    update.mutate(
      { shiftId: editing.id, body: { cancelled: !cancelled } },
      {
        onSuccess: () => {
          toast.success(cancelled ? "Shift restored" : "Shift cancelled");
          onClose();
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  return (
    <Dialog open={target !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading text-2xl">{editing ? "Edit shift" : "Plan a shift"}</DialogTitle>
          <DialogDescription>
            {editing
              ? `${editing.employee?.name ?? nameOf(editing.userId)}${cancelled ? ". This shift is cancelled." : "."}`
              : "Times are Cairo time. The employee sees the shift in the app straight away."}
          </DialogDescription>
        </DialogHeader>

        <form id="shift-form" onSubmit={onSubmit} noValidate>
          <FieldGroup className="gap-5">
            {editing ? null : (
              <Field data-invalid={errors.userId !== undefined}>
                <FieldLabel htmlFor="shift-employee">Employee</FieldLabel>
                <Controller
                  control={form.control}
                  name="userId"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="shift-employee" className="w-full" aria-invalid={errors.userId !== undefined}>
                        <SelectValue placeholder="Pick an employee" />
                      </SelectTrigger>
                      <SelectContent>
                        {employees.map((employee) => (
                          <SelectItem key={employee.id} value={employee.id}>
                            {employee.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                <FieldError errors={[errors.userId]} />
              </Field>
            )}

            <Field data-invalid={errors.date !== undefined}>
              <FieldLabel htmlFor="shift-date">Day</FieldLabel>
              <Input id="shift-date" type="date" aria-invalid={errors.date !== undefined} {...form.register("date")} />
              {date ? <FieldDescription>{formatLongDay(date)}</FieldDescription> : null}
              <FieldError errors={[errors.date]} />
            </Field>

            <Field data-invalid={errors.start !== undefined || errors.end !== undefined}>
              <FieldLabel htmlFor="shift-start">Hours</FieldLabel>
              <div className="flex items-center gap-2">
                <Input id="shift-start" type="time" aria-label="Start" aria-invalid={errors.start !== undefined} {...form.register("start")} />
                <span className="text-muted-foreground" aria-hidden>
                  to
                </span>
                <Input id="shift-end" type="time" aria-label="End" aria-invalid={errors.end !== undefined} {...form.register("end")} />
              </div>
              {endsNextDay(start ?? "", end ?? "") ? <FieldDescription>Ends the next day.</FieldDescription> : null}
              <FieldError errors={[errors.start ?? errors.end]} />
            </Field>

            <Field data-invalid={errors.location !== undefined}>
              <FieldLabel htmlFor="shift-location">Location</FieldLabel>
              <Input id="shift-location" aria-invalid={errors.location !== undefined} {...form.register("location")} />
              <FieldError errors={[errors.location]} />
            </Field>
          </FieldGroup>
        </form>

        <DialogFooter className="sm:justify-between">
          {editing ? (
            <Button variant={cancelled ? "outline" : "destructive"} onClick={toggleCancelled} disabled={busy}>
              {cancelled ? <RotateCcwIcon data-icon="inline-start" /> : <BanIcon data-icon="inline-start" />}
              {cancelled ? "Restore shift" : "Cancel shift"}
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button type="submit" form="shift-form" disabled={busy}>
              {busy ? <Loader2Icon className="animate-spin" data-icon="inline-start" /> : null}
              {editing ? "Save shift" : "Add shift"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
