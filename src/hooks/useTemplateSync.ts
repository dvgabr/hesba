import { useEffect, useRef } from 'react';

import {
  createListFromTemplate,
} from '@/features/shopping-lists/repository';
import { peekLocalData } from '@/services/local/db';
import { useSessionStore } from '@/store/session';
import { dueTemplates } from '@/utils/listTemplates';
import { localIsoDate } from '@/utils/dates';

/**
 * Makes the list for every repeating template that has come due.
 *
 * Runs once per app start, not on a timer: the app cannot create anything while
 * it is closed, so opening it is the moment a missed week is caught up. A
 * template advances its own date inside the same transaction as the copy, so a
 * second start cannot produce the same list twice.
 */
export function useTemplateSync(): void {
  const uid = useSessionStore((state) => state.session?.uid ?? '');
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current || !uid) return;
    ran.current = true;
    const data = peekLocalData();
    if (!data) return;
    const today = localIsoDate(new Date());
    const due = dueTemplates(data.shoppingLists, today);
    for (const template of due) {
      void createListFromTemplate(template.id, uid, today).catch(() => {
        // A template that cannot be copied is retried on the next start.
      });
    }
  }, [uid]);
}
