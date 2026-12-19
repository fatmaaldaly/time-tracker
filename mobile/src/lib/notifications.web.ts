import type { Reminder } from "./reminders";

/*
 * Web build of notifications.ts (Metro picks this file on web). expo-notifications has no web version,
 * so reminders are off there and the package isn't loaded at all. Keep the exports in step with
 * notifications.ts.
 */

export const remindersSupported = false;

export async function requestReminderPermission(): Promise<boolean> {
  return false;
}

export async function hasReminderPermission(): Promise<boolean> {
  return false;
}

export async function syncReminders(_wanted: Reminder[]): Promise<void> {}

export async function cancelAllReminders(): Promise<void> {}

export async function loadRemindersEnabled(): Promise<boolean> {
  return false;
}

export async function saveRemindersEnabled(_enabled: boolean): Promise<void> {}
