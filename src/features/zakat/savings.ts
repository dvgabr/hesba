import type {
  CurrencyCode,
  SavingsAsset,
  ZakatAsset,
  ZakatState,
} from '@/types';

/**
 * Savings is the source of wealth for Zakat. This adapter is the only place
 * that knows how a Savings record maps onto a Zakat holding, so the mapping can
 * be asserted in tests without a renderer.
 *
 * Cash, bank money and gold are the only kinds Savings can hold, so they map to
 * the `cash` and `gold` Zakat types. Anything else the Zakat module used to
 * offer is not created here and never needs a second entry.
 */

/** Zakat type a Savings record becomes. */
export function savingsAssetType(asset: Pick<SavingsAsset, 'kind'>): 'cash' | 'gold' {
  return asset.kind === 'gold' ? 'gold' : 'cash';
}

/** A Savings record expressed as the fields a Zakat holding needs. */
export interface SavingsZakatAsset {
  savingsId: string;
  name: string;
  type: 'cash' | 'gold';
  currency: CurrencyCode;
  /** Value in the Zakat base currency. */
  valueMinor: number;
  grams?: number;
  karat?: number;
  notes?: string;
  /** The Savings record's revision that this copy came from. */
  savingsUpdatedAt: number;
}

/**
 * Current value of a Savings record in the Zakat base currency.
 *
 * The Savings screen already values gold at today's price and converts foreign
 * currency, so the screens pass that number in. Without it the recorded amount
 * is used: the record's own currency when it already matches, otherwise the
 * cost basis captured when it was saved.
 */
export function savingsBaseValueMinor(
  asset: SavingsAsset,
  baseCurrency: CurrencyCode,
  currentBaseMinor?: number,
): number {
  if (currentBaseMinor !== undefined && Number.isFinite(currentBaseMinor)) {
    return Math.max(0, Math.round(currentBaseMinor));
  }
  if (asset.currency === baseCurrency) return Math.max(0, Math.round(asset.amountMinor));
  const basis = asset.originalBaseValueMinor;
  if (asset.originalBaseCurrency === baseCurrency && basis !== undefined) {
    return Math.max(0, Math.round(basis));
  }
  return Math.max(0, Math.round(asset.amountMinor));
}

/** Free-text location and note, collapsed into the single Zakat note field. */
function savingsNote(asset: SavingsAsset): string | undefined {
  const parts = [asset.place?.trim(), asset.notes?.trim()].filter(
    (part): part is string => Boolean(part),
  );
  return parts.length > 0 ? parts.join(' · ') : undefined;
}

export function savingsToZakatAsset(
  asset: SavingsAsset,
  baseCurrency: CurrencyCode,
  currentBaseMinor?: number,
): SavingsZakatAsset {
  const type = savingsAssetType(asset);
  return {
    savingsId: asset.id,
    name: asset.name,
    type,
    currency: asset.currency ?? baseCurrency,
    valueMinor: savingsBaseValueMinor(asset, baseCurrency, currentBaseMinor),
    grams: type === 'gold' ? asset.grams : undefined,
    karat: type === 'gold' ? (asset.karat ?? 24) : undefined,
    notes: savingsNote(asset),
    savingsUpdatedAt: asset.updatedAt,
  };
}

/**
 * Price of one gram of 24k gold implied by a Savings record, in the record's
 * currency. Used to seed the Zakat gold price so gold is valued instead of
 * sitting at zero when the profile has no price yet.
 */
export function gold24kPriceMinor(asset: SavingsAsset): number | undefined {
  if (asset.kind !== 'gold') return undefined;
  const price = asset.pricePerGramMinor;
  const karat = asset.karat;
  if (!price || price <= 0) return undefined;
  if (!karat || !Number.isInteger(karat) || karat < 1 || karat > 24) return undefined;
  return Math.round((price * 24) / karat);
}

/** Newest 24k gram price among the gold records, or undefined when none has one. */
export function savingsGoldPriceMinor(
  savings: readonly SavingsAsset[],
): number | undefined {
  const gold = savings
    .filter((asset) => asset.kind === 'gold')
    .sort((a, b) => b.updatedAt - a.updatedAt);
  for (const asset of gold) {
    const price = gold24kPriceMinor(asset);
    if (price !== undefined) return price;
  }
  return undefined;
}

/**
 * 24k price implied by the live per-gram quote the Savings screen is already
 * showing. Falling back to the stored price keeps the value sensible offline.
 */
export function liveGoldPriceMinor(
  entries: readonly { karat?: number; marketPriceMinor?: number }[],
): number | undefined {
  for (const entry of entries) {
    const karat = entry.karat ?? 24;
    const price = entry.marketPriceMinor;
    if (!price || price <= 0) continue;
    if (!Number.isInteger(karat) || karat < 1 || karat > 24) continue;
    return Math.round((price * 24) / karat);
  }
  return undefined;
}

export interface SavingsDrift {
  /** Savings records that have no Zakat copy yet. */
  added: SavingsAsset[];
  /** Savings records whose copy is older than the Savings revision. */
  updated: SavingsAsset[];
  /** Linked copies whose Savings record no longer exists. */
  removed: ZakatAsset[];
  total: number;
}

/**
 * What a sync would change. Read-only, so the dashboard can show a "changes
 * waiting" hint and the confirmation dialog can say exactly what will happen.
 */
export function savingsDrift(
  assets: readonly ZakatAsset[],
  savings: readonly SavingsAsset[],
  ignored: readonly string[] = [],
): SavingsDrift {
  const ignoredIds = new Set(ignored);
  const linked = new Map<string, ZakatAsset>();
  for (const asset of assets) {
    if (asset.savingsId) linked.set(asset.savingsId, asset);
  }
  const savingsIds = new Set(savings.map((asset) => asset.id));

  const added: SavingsAsset[] = [];
  const updated: SavingsAsset[] = [];
  for (const record of savings) {
    if (ignoredIds.has(record.id)) continue;
    const copy = linked.get(record.id);
    if (!copy) {
      added.push(record);
      continue;
    }
    if ((copy.savingsUpdatedAt ?? 0) < record.updatedAt) updated.push(record);
  }

  const removed: ZakatAsset[] = [];
  for (const [savingsId, copy] of linked) {
    if (!savingsIds.has(savingsId) && !ignoredIds.has(savingsId)) removed.push(copy);
  }

  return { added, updated, removed, total: added.length + updated.length + removed.length };
}

/** True when the profile has no price but Savings knows one. */
export function shouldSeedGoldPrice(state: ZakatState, savings: readonly SavingsAsset[]): boolean {
  if (state.profile.goldPricePerGramMinor > 0) return false;
  return savingsGoldPriceMinor(savings) !== undefined;
}
