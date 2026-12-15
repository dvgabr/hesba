import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { REMINDER_HOUR, type ReminderItem } from '@/utils/reminderPlan';

/**
 * Local reminders, scheduled on the device.
 *
 * Nothing is sent anywhere: the app asks the OS to wake it on a date and show a
 * notification it composed itself. The identifiers of what was scheduled are
 * kept, so a resync cancels exactly its own reminders and never leaves
 * duplicates behind when a due date moves.
 */
export const REMINDER_IDS_KEY = 'family-expenses-reminders-v1';
const CHANNEL_ID = 'reminders';

let configured = false;

/** Tells the OS how to present a notification while the app is open. */
export function configureNotifications(): void {
  if (configured) return;
  configured = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // The web build has no notification handler; the app still runs there.
  }
}

export async function ensureReminderPermission(): Promise<boolean> {
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    const asked = await Notifications.requestPermissionsAsync();
    return asked.granted;
  } catch {
    return false;
  }
}

async function prepareChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Reminders',
      importance: AndroidImportance.DEFAULT,
    });
  } catch {
    // A missing channel only costs the grouping, never the reminder itself.
  }
}

async function scheduledIds(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(REMINDER_IDS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

async function cancelAll(): Promise<void> {
  const ids = await scheduledIds();
  for (const id of ids) {
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {
      // Already delivered or removed: nothing to do.
    }
  }
  await AsyncStorage.setItem(REMINDER_IDS_KEY, '[]');
}

function fireDate(day: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), REMINDER_HOUR, 0, 0);
}

/**
 * Replaces every reminder with the given plan. Returns how many were scheduled,
 * so the settings screen can say something true about the result.
 */
export async function syncReminders(items: readonly ReminderItem[]): Promise<number> {
  configureNotifications();
  await cancelAll();
  await prepareChannel();

  const ids: string[] = [];
  for (const item of items) {
    const date = fireDate(item.date);
    if (!date) continue;
    try {
      const id = await Notifications.scheduleNotificationAsync({
        content: { title: item.title, body: item.body, data: { reminder: item.id } },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date,
          channelId: CHANNEL_ID,
        },
      });
      ids.push(id);
    } catch {
      // One refused reminder must not stop the rest of the plan.
    }
  }
  await AsyncStorage.setItem(REMINDER_IDS_KEY, JSON.stringify(ids));
  return ids.length;
}

/** Removes every reminder the app scheduled. */
export async function clearReminders(): Promise<void> {
  await cancelAll();
}
