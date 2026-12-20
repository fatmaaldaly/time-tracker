import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useClock, useUpcomingShifts } from "@/hooks/use-api";
import {
  cancelAllReminders,
  hasReminderPermission,
  loadRemindersEnabled,
  nextScheduledReminder,
  remindersSupported,
  requestReminderPermission,
  saveRemindersEnabled,
  sendTestReminder,
  syncReminders,
  type ScheduledReminder,
} from "@/lib/notifications";
import { breakReminder, shiftReminders, type Reminder } from "@/lib/reminders";

interface RemindersContextValue {
  supported: boolean;
  enabled: boolean;
  /** Turning on asks for permission; resolves false if the phone refuses. */
  setEnabled: (enabled: boolean) => Promise<boolean>;
  /** The earliest reminder the phone has scheduled, read back after each sync. */
  next: ScheduledReminder | null;
  /** The last sync with the phone failed: reminders may be missing or out of date. */
  syncFailed: boolean;
  sendTest: () => Promise<void>;
}

const RemindersContext = createContext<RemindersContextValue | null>(null);

/**
 * Keeps the phone's scheduled reminders in step with the shift plan and the clock: a new shift, a
 * cancelled one, a clock-in, a break or a clock-out each reschedules them. Signed-in screens only.
 */
export function RemindersProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabledState] = useState(false);
  const [next, setNext] = useState<ScheduledReminder | null>(null);
  const [syncFailed, setSyncFailed] = useState(false);
  const shifts = useUpcomingShifts();
  const clock = useClock();

  useEffect(() => {
    let active = true;
    void (async () => {
      // Permission can be withdrawn in the phone's settings: treat that as off.
      const on = (await loadRemindersEnabled()) && (await hasReminderPermission());
      if (active) setEnabledState(on);
    })();
    return () => {
      active = false;
    };
  }, []);

  const shiftList = shifts.data;
  const clockData = clock.data;
  // The clock refreshes every minute while clocked in; skip the sync when nothing would change.
  const lastSynced = useRef<string | null>(null);
  useEffect(() => {
    if (!enabled) {
      lastSynced.current = null;
      return;
    }
    if (shiftList === undefined || clockData === undefined) return;
    // Work in server time (the times on shifts and entries), then convert to the phone's clock.
    const offset = clockData.offsetMs;
    const serverNow = Date.now() + offset;
    const wanted: Reminder[] = [...shiftReminders(shiftList, serverNow)];
    const breakDue = breakReminder(clockData.entry, clockData.breakRules, serverNow);
    if (breakDue !== null) wanted.push(breakDue);
    const onPhone = wanted.map((reminder) => ({ ...reminder, fireAt: reminder.fireAt - offset }));
    const signature = onPhone.map((reminder) => `${reminder.id}@${Math.round(reminder.fireAt / 60_000)}`).join(",");
    if (signature === lastSynced.current) return;
    lastSynced.current = signature;
    void syncReminders(onPhone)
      .then(async () => {
        setSyncFailed(false);
        setNext(await nextScheduledReminder());
      })
      .catch(() => {
        lastSynced.current = null;
        setSyncFailed(true);
      });
  }, [enabled, shiftList, clockData]);

  // Once the shown reminder has gone off, read the phone's list again so the next one is shown.
  useEffect(() => {
    if (next === null) return;
    const timer = setTimeout(
      () => {
        void nextScheduledReminder()
          .then(setNext)
          .catch(() => setNext(null));
      },
      Math.max(0, next.fireAt - Date.now()) + 1000,
    );
    return () => clearTimeout(timer);
  }, [next]);

  const setEnabled = async (next: boolean) => {
    if (!next) {
      setEnabledState(false);
      await saveRemindersEnabled(false);
      await cancelAllReminders().catch(() => undefined);
      setNext(null);
      setSyncFailed(false);
      return true;
    }
    const granted = await requestReminderPermission();
    if (granted) {
      setEnabledState(true);
      await saveRemindersEnabled(true);
    }
    return granted;
  };

  return (
    <RemindersContext.Provider value={{ supported: remindersSupported, enabled, setEnabled, next, syncFailed, sendTest: sendTestReminder }}>{children}</RemindersContext.Provider>
  );
}

export function useReminders(): RemindersContextValue {
  const value = useContext(RemindersContext);
  if (value === null) throw new Error("useReminders must be used inside <RemindersProvider>");
  return value;
}
