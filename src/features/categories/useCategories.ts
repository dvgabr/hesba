import type { Category } from '@/types';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { selectVisibleCategories } from './repository';

const EMPTY: Category[] = [];

export function useCategories(householdId: string | null) {
  const { data, loading } = useLocalQuery('categories:visible', selectVisibleCategories, ['categories']);

  if (!householdId) return { categories: EMPTY, loading: false };
  return { categories: data ?? EMPTY, loading };
}
