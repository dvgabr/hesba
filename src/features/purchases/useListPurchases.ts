import type { Purchase } from '@/types';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { selectListPurchases } from './repository';

const EMPTY: Purchase[] = [];

export function useListPurchases(listId: string | null) {
  const key = `purchases:list:${listId ?? 'none'}`;
  const { data } = useLocalQuery(key, (store) => selectListPurchases(store, listId ?? ''), ['purchases']);
  return { purchases: listId ? data ?? EMPTY : EMPTY };
}
