import { useEffect, useRef } from 'react';

import { resolveSchedule } from '@/features/zakat/calculations/hawl';
import { clearReminders, syncReminders } from '@/services/reminders';
import { peekLocalData, subscribeLocalData } from '@/services/local/db';
import { usePreferencesStore } from '@/store/preferences';
import { useLanguage } from './useStrings';
import { localIsoDate } from '@/utils/dates';
import { planReminders } from '@/utils/reminderPlan';

/** Data changes arrive in bursts; one resync after the burst is enough. */
const RESYNC_DELAY_MS = 1500;

/**
 * Keeps the device's reminders in step with the records.
 *
 * A due date, a shopping date or the Hawl can change at any time, so the plan
 * is rebuilt whenever the store publishes and after a short pause, then handed
 * to the scheduler, which replaces the previous set. Turning the switch off
 * removes every reminder the app scheduled.
 */
export function useReminderSync(): void {
  const enabled = usePreferencesStore((state) => state.reminders);
  const currency = usePreferencesStore((state) => state.currency);
  const language = useLanguage();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!enabled) {
      void clearReminders();
      return undefined;
    }

    const run = () => {
      const data = peekLocalData();
      if (!data) return;
      const today = localIsoDate(new Date());
      const zakat = data.zakat[0];
      const schedule = zakat ? resolveSchedule(zakat.profile, today) : null;
      const items = planReminders({
        today,
        dues: data.dues,
        lists: data.shoppingLists,
        zakatDueDate: schedule?.dueDate,
        currency,
        language,
      });
      void syncReminders(items);
    };

    run();
    const unsubscribe = subscribeLocalData(() => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(run, RESYNC_DELAY_MS);
    });

    return () => {
      if (timer.current) clearTimeout(timer.current);
      unsubscribe();
    };
  }, [enabled, currency, language]);
}
