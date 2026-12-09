import { seedProducts } from '@/constants/products';
import type { Product } from '@/types';
import { normalizeText } from '@/utils/search';
import { createProductMatcher, findMatchingProduct } from '../matching';

/**
 * The original linear-scan implementation, kept verbatim as the reference the
 * indexed matcher must agree with on every input.
 */
function terms(product: Product): string[] {
  return [...new Set(
    [product.name, product.nameEn, product.nameAr, ...(product.normalizedNames ?? [])]
      .filter((value): value is string => typeof value === 'string' && value.length > 0)
      .map(normalizeText),
  )];
}
function singularize(value: string): string {
  if (/^[a-z0-9 ]+$/.test(value) && value.length > 3) {
    if (value.endsWith('es')) return value.slice(0, -2);
    if (value.endsWith('s')) return value.slice(0, -1);
  }
  if (/^[\u0600-\u06FF ]+$/.test(value) && value.length > 3) {
    if (value.endsWith('ات')) return value.slice(0, -2);
    if (value.endsWith('ين')) return value.slice(0, -2);
    if (value.endsWith('ه')) return value.slice(0, -1);
  }
  return value;
}
function distance(a: string, b: string, max = 1): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current.push(Math.min((previous[j] ?? 0) + 1, (current[j - 1] ?? 0) + 1, (previous[j - 1] ?? 0) + cost));
    }
    previous = current;
  }
  return previous[b.length] ?? max + 1;
}
function referenceFind(products: readonly Product[], name: string): Product | undefined {
  const target = normalizeText(name);
  if (!target) return undefined;
  const exact = products.find((product) => terms(product).includes(target));
  if (exact) return exact;
  const folded = singularize(target);
  const plural = products.find((product) => terms(product).some((term) => singularize(term) === folded));
  if (plural) return plural;
  if (!/^[a-z0-9 ]{5,}$/.test(folded)) return undefined;
  const candidates = products.filter((product) =>
    terms(product).some((term) => {
      const candidate = singularize(term);
      return /^[a-z0-9 ]{5,}$/.test(candidate) && distance(folded, candidate) <= 1;
    }),
  );
  return candidates.length === 1 ? candidates[0] : undefined;
}

function product(id: string, name: string, extra: Partial<Product> = {}): Product {
  return {
    id,
    householdId: 'local-household',
    name,
    normalizedNames: [normalizeText(name)],
    categoryId: 'groceries',
    defaultUnit: 'piece',
    createdBy: 'local-user',
    createdAt: 0,
    updatedAt: 0,
    isActive: true,
    purchaseCount: 0,
    ...extra,
  };
}

describe('indexed product matcher', () => {
  const catalog = [
    ...seedProducts('local-household', 'local-user', 0),
    product('u1', 'Tomatoe Paste'),
    product('u2', 'Green Beens'),
    product('u3', 'Green Beans!'),
    product('u4', 'قهوة تركي'),
  ];

  // Real names, plurals, one-letter typos, ambiguous near-misses, Arabic and noise.
  const probes = [
    ...catalog.flatMap((entry) => [entry.name, entry.nameEn, entry.nameAr]).filter((v): v is string => Boolean(v)),
    ...catalog.flatMap((entry) => [`${entry.nameEn ?? entry.name}s`, `${entry.nameEn ?? entry.name}es`]),
    'tomoto', 'tomatoes', 'tomatoe', 'bananna', 'applee', 'green beanz', 'green beens', 'milkk', 'MILK',
    'طماطم', 'طماطمات', 'بيضه', 'بيض', 'قهوه', '  ', '', 'zzzzzz', 'a', 'ab', 'rice ', ' RICE',
  ];

  it('agrees with the original linear scan on every probe', () => {
    for (const probe of probes) {
      expect(findMatchingProduct(catalog, probe)?.id).toBe(referenceFind(catalog, probe)?.id);
    }
  });

  it('keeps catalog order as the tie-break for duplicate names', () => {
    const first = product('first', 'Olive Oil');
    const second = product('second', 'Olive Oil');
    expect(findMatchingProduct([first, second], 'olive oil')?.id).toBe('first');
    expect(findMatchingProduct([second, first], 'olive oils')?.id).toBe('second');
  });

  it('refuses to guess between two equally close typos', () => {
    const catalogWithTwins = [product('a', 'Green Beens'), product('b', 'Green Beams')];
    expect(findMatchingProduct(catalogWithTwins, 'green beans')).toBeUndefined();
    expect(referenceFind(catalogWithTwins, 'green beans')).toBeUndefined();
  });

  it('sees products added mid-batch, like the original per-line lookup did', () => {
    const matcher = createProductMatcher(catalog);
    expect(matcher.find('Zebra Beans')).toBeUndefined();
    const created = product('zebra', 'Zebra Beans');
    matcher.add(created);
    expect(matcher.find('zebra beans')?.id).toBe('zebra');
    expect(matcher.find('Zebra Bean')?.id).toBe('zebra');
  });
});
