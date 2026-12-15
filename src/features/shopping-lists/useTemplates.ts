import type { ShoppingList } from '@/types';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { selectTemplates } from './repository';

const EMPTY: ShoppingList[] = [];

/** Saved list templates, newest first. */
export function useTemplates() {
  const { data, loading } = useLocalQuery('listTemplates:all', selectTemplates, ['shoppingLists']);
  return { templates: data ?? EMPTY, loading };
}
