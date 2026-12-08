import type { Product } from '@/types';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { selectProducts } from './repository';

const EMPTY: Product[] = [];

/**
 * The catalog is derived from the shared local store with a cached selector:
 * mounting this hook on a second screen is synchronous and does not re-sort.
 */
export function useProducts(householdId: string | null) {
  const { data, loading } = useLocalQuery('products', selectProducts, ['products']);

  if (!householdId) return { products: EMPTY, loading: false, error: null as string | null };
  return { products: data ?? EMPTY, loading, error: null as string | null };
}
