import type { Due } from '@/types';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { selectDues } from './repository';

const EMPTY: Due[] = [];

/** Due records are read from the shared local store with a cached selector. */
export function useDues(householdId: string | null) {
  const { data, loading } = useLocalQuery('dues', selectDues, ['dues']);

  if (!householdId) return { dues: EMPTY, loading: false, error: null as string | null };
  return { dues: data ?? EMPTY, loading, error: null as string | null };
}
