import { zodResolver } from "@hookform/resolvers/zod";
import { loginBodySchema, type LoginBody } from "@time-tracker/shared";
import { Loader2Icon, TimerIcon, TriangleAlertIcon } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Navigate } from "react-router";
import { Button } from "@/components/ui/button.tsx";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field.tsx";
import { Input } from "@/components/ui/input.tsx";
import { useDocumentTitle } from "@/hooks/use-document-title.ts";
import { useNow } from "@/hooks/use-now.ts";
import { errorMessage } from "@/lib/api.ts";
import { cairoDate, formatLongDay, formatTime } from "@/lib/format.ts";
import { useAuth } from "@/providers/auth-provider.tsx";

export function LoginPage() {
  const { state, signIn } = useAuth();
  useDocumentTitle("Sign in");
  const [failure, setFailure] = useState<string | null>(null);
  const form = useForm<LoginBody>({
    resolver: zodResolver(loginBodySchema),
    defaultValues: { email: "", password: "" },
  });

  if (state.status === "signed-in") return <Navigate to="/" replace />;

  const notice = failure ?? (state.status === "signed-out" ? state.notice : null);
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFailure(null);
    try {
      await signIn(values.email, values.password);
    } catch (error) {
      setFailure(errorMessage(error));
    }
  });

  return (
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]">
      <CairoClockPanel />

      <main className="flex items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-sm space-y-8">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 lg:hidden">
              <span className="grid size-8 place-items-center rounded-md bg-primary text-primary-foreground">
                <TimerIcon className="size-4.5" aria-hidden />
              </span>
              <span className="font-heading text-xl font-semibold">Time Tracker</span>
            </div>
            <h1 className="text-4xl leading-none font-semibold tracking-tight">Sign in</h1>
            <p className="text-sm text-muted-foreground">
              For managers and admins. Approve hours, plan shifts and export reports.
            </p>
          </div>

          {notice ? (
            <div
              role="alert"
              className="flex gap-2.5 rounded-lg border border-late/25 bg-late-soft px-3.5 py-3 text-sm text-foreground"
            >
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-late" aria-hidden />
              <p>{notice}</p>
            </div>
          ) : null}

          <form onSubmit={onSubmit} noValidate>
            <FieldGroup className="gap-5">
              <Field data-invalid={errors.email !== undefined}>
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input
                  id="email"
                  type="email"
                  autoComplete="username"
                  autoFocus
                  className="h-10"
                  aria-invalid={errors.email !== undefined}
                  {...form.register("email")}
                />
                <FieldError errors={[errors.email]} />
              </Field>
              <Field data-invalid={errors.password !== undefined}>
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  className="h-10"
                  aria-invalid={errors.password !== undefined}
                  {...form.register("password")}
                />
                <FieldError errors={[errors.password]} />
              </Field>
              <Button type="submit" size="lg" className="h-10 w-full text-base" disabled={isSubmitting}>
                {isSubmitting ? <Loader2Icon className="animate-spin" data-icon="inline-start" /> : null}
                {isSubmitting ? "Signing in…" : "Sign in"}
              </Button>
            </FieldGroup>
          </form>
        </div>
      </main>
    </div>
  );
}

/** The wall clock every punch is measured against: Cairo time, large. */
function CairoClockPanel() {
  const now = new Date(useNow(1000));
  const iso = now.toISOString();
  const seconds = String(now.getUTCSeconds()).padStart(2, "0");

  return (
    <aside className="relative hidden flex-col justify-between overflow-hidden bg-sidebar p-10 text-sidebar-foreground lg:flex xl:p-14">
      <div className="flex items-center gap-2.5">
        <span className="grid size-9 place-items-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
          <TimerIcon className="size-5" aria-hidden />
        </span>
        <span className="font-heading text-2xl font-semibold text-white">Time Tracker</span>
      </div>

      <div aria-hidden className="space-y-4">
        <p className="text-lg">{formatLongDay(cairoDate(now))} in Cairo</p>
        <p className="figures flex items-start text-[clamp(7rem,13vw,12rem)] leading-[0.8] font-semibold text-white">
          {formatTime(iso)}
          <span className="ml-3 text-[0.28em] leading-none text-sidebar-primary">{seconds}</span>
        </p>
      </div>

      <p className="max-w-md text-sm leading-relaxed">
        Every clock-in, break and clock-out is stamped by the server in Cairo time, so the hours you approve
        here are the hours your team worked.
      </p>
    </aside>
  );
}
