import type { Reminder } from "./reminders";

/*
 * Web build of notifications.ts (Metro picks this file on web). expo-notifications has no web version,
 * so reminders are off there and the package isn't loaded at all. Keep the exports in step with
 * notifications.ts.
 */

export const remindersSupported = false;
export const TEST_REMINDER_DELAY_SECONDS = 5;

export interface ScheduledReminder {
  title: string;
  /** Phone time (ms). */
  fireAt: number;
}

export async function requestReminderPermission(): Promise<boolean> {
  return false;
}

export async function hasReminderPermission(): Promise<boolean> {
  return false;
}

export async function syncReminders(_wanted: Reminder[]): Promise<void> {}

export async function nextScheduledReminder(): Promise<ScheduledReminder | null> {
  return null;
}

export async function sendTestReminder(): Promise<void> {}

export async function cancelAllReminders(): Promise<void> {}

export async function loadRemindersEnabled(): Promise<boolean> {
  return false;
}

export async function saveRemindersEnabled(_enabled: boolean): Promise<void> {}
