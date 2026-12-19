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
    content: { title: reminder.title, body: reminder.body },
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
