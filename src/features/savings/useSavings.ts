import type { SavingsAsset } from '@/types';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { selectSavings } from './repository';

const EMPTY: SavingsAsset[] = [];

/** Savings records are read from the shared local store with a cached selector. */
export function useSavings(householdId: string | null) {
  const { data, loading } = useLocalQuery('savings', selectSavings, ['savings']);

  if (!householdId) return { assets: EMPTY, loading: false, error: null as string | null };
  return { assets: data ?? EMPTY, loading, error: null as string | null };
}
