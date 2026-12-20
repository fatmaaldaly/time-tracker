import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { BREAK_REMINDER_ID, SHIFT_REMINDER_PREFIX, type Reminder } from "./reminders";

/*
 * Local reminders scheduled on the phone (no push server): before each shift and when a break is
 * due. They work in Expo Go and in builds. expo-notifications has no web version, so on web the
 * feature is off and these functions do nothing.
 */

export const remindersSupported = Platform.OS === "ios" || Platform.OS === "android";

const CHANNEL_ID = "reminders";
const PREFERENCE_KEY = "time-tracker.reminders";
const TEST_REMINDER_ID = "test-reminder";
export const TEST_REMINDER_DELAY_SECONDS = 5;

if (remindersSupported) {
  // Show reminders even while the app is open.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** Android needs a channel before it shows the permission prompt (Android 13+) or any reminder. */
async function ensureChannel() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: "Shift and break reminders",
    // A real runtime export: the lint rule can't follow how the package compiles its enums.
    // eslint-disable-next-line import/namespace
    importance: Notifications.AndroidImportance.HIGH,
  });
}

/** Asks for permission if it hasn't been refused for good. True when reminders can be shown. */
export async function requestReminderPermission(): Promise<boolean> {
  if (!remindersSupported) return false;
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

export async function hasReminderPermission(): Promise<boolean> {
  if (!remindersSupported) return false;
  return (await Notifications.getPermissionsAsync()).granted;
}

async function schedule(reminder: Reminder) {
  await Notifications.scheduleNotificationAsync({
    identifier: reminder.id,
    // The fire time is kept in the data: the trigger's shape differs between iOS and Android.
    content: { title: reminder.title, body: reminder.body, data: { fireAt: reminder.fireAt } },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: reminder.fireAt,
      channelId: CHANNEL_ID,
    },
  });
}

/**
 * Makes the phone's scheduled reminders match the given ones: cancels ours that are no longer
 * wanted and (re)schedules the rest. Reminders with the same id replace each other.
 */
export async function syncReminders(wanted: Reminder[]): Promise<void> {
  if (!remindersSupported) return;
  const wantedIds = new Set(wanted.map((reminder) => reminder.id));
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const ours = scheduled.filter(
    (item) => item.identifier.startsWith(SHIFT_REMINDER_PREFIX) || item.identifier === BREAK_REMINDER_ID,
  );
  await Promise.all(
    ours
      .filter((item) => !wantedIds.has(item.identifier))
      .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)),
  );
  await ensureChannel();
  await Promise.all(wanted.map(schedule));
}

export interface ScheduledReminder {
  title: string;
  /** Phone time (ms). */
  fireAt: number;
}

/** The earliest of our reminders the phone has scheduled, so the user can see they are set. */
export async function nextScheduledReminder(): Promise<ScheduledReminder | null> {
  if (!remindersSupported) return null;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const now = Date.now();
  let next: ScheduledReminder | null = null;
  for (const item of scheduled) {
    const ours = item.identifier.startsWith(SHIFT_REMINDER_PREFIX) || item.identifier === BREAK_REMINDER_ID;
    const fireAt = item.content.data?.fireAt;
    // A reminder that has already gone off is not "next", even if the phone still lists it.
    if (!ours || typeof fireAt !== "number" || fireAt <= now) continue;
    if (next === null || fireAt < next.fireAt) next = { title: item.content.title ?? "", fireAt };
  }
  return next;
}

/** Shows a reminder in a few seconds, through the same channel, to check the phone displays them. */
export async function sendTestReminder(): Promise<void> {
  if (!remindersSupported) return;
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    identifier: TEST_REMINDER_ID,
    content: { title: "Test reminder", body: "Reminders are working on this phone." },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: TEST_REMINDER_DELAY_SECONDS,
      channelId: CHANNEL_ID,
    },
  });
}

export async function cancelAllReminders(): Promise<void> {
  if (!remindersSupported) return;
  await syncReminders([]);
}

/** Whether the user turned reminders on. Off until they do, so the app never asks out of the blue. */
export async function loadRemindersEnabled(): Promise<boolean> {
  if (!remindersSupported) return false;
  try {
    return (await SecureStore.getItemAsync(PREFERENCE_KEY)) === "on";
  } catch {
    return false;
  }
}

export async function saveRemindersEnabled(enabled: boolean): Promise<void> {
  if (!remindersSupported) return;
  try {
    if (enabled) await SecureStore.setItemAsync(PREFERENCE_KEY, "on");
    else await SecureStore.deleteItemAsync(PREFERENCE_KEY);
  } catch {
    // Not saved: reminders stay as chosen until the app restarts.
  }
}
