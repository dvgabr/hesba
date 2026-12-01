import { useEffect, useState } from 'react';

import type { Category } from '@/types';
import { visibleCategories, watchCategories } from './repository';

interface CategoryState {
  key: string;
  categories: Category[];
  loading: boolean;
}

export function useCategories(householdId: string | null) {
  const key = householdId ?? 'none';
  const [state, setState] = useState<CategoryState>({
    key,
    categories: [],
    loading: Boolean(householdId),
  });

  useEffect(() => {
    if (!householdId) return undefined;
    return watchCategories(
      householdId,
      (categories) => setState({ key: householdId, categories, loading: false }),
    );
  }, [householdId]);

  const current = state.key === key ? state : { key, categories: [] as Category[], loading: Boolean(householdId) };
  return {
    categories: visibleCategories(current.categories, householdId ?? ''),
    loading: current.loading,
  };
}
