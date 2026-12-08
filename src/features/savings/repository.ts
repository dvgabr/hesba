import {
  CURRENCIES,
  type CurrencyCode,
  type SavingsAsset,
  type SavingsKind,
} from '@/types';
import { AppError, toAppError } from '@/services/errors';
import {
  LOCAL_HOUSEHOLD_ID,
  mutateLocalData,
  watchLocalRows,
  type LocalData,
} from '@/services/local/db';
import { createId } from '@/utils/id';
import { goldValueMinor, sortSavings } from '@/utils/savings';

/** Values accepted by the repository; screens pass the validated form output. */
export interface SavingsInput {
  kind: SavingsKind;
  name: string;
  currency: CurrencyCode;
  amountMinor: number;
  grams?: number;
  karat?: number;
  pricePerGramMinor?: number;
  originalBaseValueMinor?: number;
  originalBaseCurrency?: CurrencyCode;
  place?: string;
  notes?: string;
}

/** Pure selector shared by every savings consumer through `useLocalQuery`. */
export function selectSavings(data: LocalData): SavingsAsset[] {
  return sortSavings(data.savings);
}

export function watchSavings(
  _householdId: string,
  listener: (assets: SavingsAsset[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  return watchLocalRows(
    (data) => data.savings,
    (assets) => listener(sortSavings(assets)),
    onError,
  );
}

/**
 * Screens validate through the form schema, but repositories are also called
 * from tests, so the same invariants are enforced here before writing.
 */
function normalize(values: SavingsInput): SavingsInput {
  if (values.name.trim().length < 2) {
    throw new AppError('savings/invalid', 'Enter a name');
  }
  if (!CURRENCIES.includes(values.currency)) {
    throw new AppError('savings/invalid', 'Choose a currency');
  }
  if (values.kind === 'gold') {
    if (!values.grams || !Number.isFinite(values.grams) || values.grams <= 0) {
      throw new AppError('savings/invalid', 'Enter the weight in grams');
    }
    if (
      !values.karat ||
      !Number.isInteger(values.karat) ||
      values.karat < 1 ||
      values.karat > 24
    ) {
      throw new AppError('savings/invalid', 'Karat must be between 1 and 24');
    }
    if (
      !values.pricePerGramMinor ||
      !Number.isFinite(values.pricePerGramMinor) ||
      values.pricePerGramMinor <= 0
    ) {
      throw new AppError('savings/invalid', 'Enter a valid price per gram');
    }
    // Gold value is always derived, never trusted from the caller.
    return {
      ...values,
      name: values.name.trim(),
      amountMinor: goldValueMinor(values.grams, values.pricePerGramMinor),
    };
  }

  if (!Number.isFinite(values.amountMinor) || values.amountMinor <= 0) {
    throw new AppError('savings/invalid', 'Enter a valid amount');
  }
  // Switching a gold record back to cash must not leave gold fields behind.
  return {
    ...values,
    name: values.name.trim(),
    grams: undefined,
    karat: undefined,
    pricePerGramMinor: undefined,
  };
}

export async function createSavingsAsset(
  uid: string,
  values: SavingsInput,
): Promise<string> {
  try {
    const input = normalize(values);
    const id = createId();
    await mutateLocalData((data) => {
      const now = Date.now();
      data.savings.push({
        id,
        householdId: LOCAL_HOUSEHOLD_ID,
        kind: input.kind,
        name: input.name,
        currency: input.currency,
        amountMinor: input.amountMinor,
        grams: input.grams,
        karat: input.karat,
        pricePerGramMinor: input.pricePerGramMinor,
        originalBaseValueMinor: input.originalBaseValueMinor,
        originalBaseCurrency: input.originalBaseCurrency,
        place: input.place,
        notes: input.notes,
        createdBy: uid,
        createdAt: now,
        updatedAt: now,
      });
    }, ['savings']);
    return id;
  } catch (error) {
    throw toAppError(error, 'Unable to save this saving record');
  }
}

export async function updateSavingsAsset(
  id: string,
  values: SavingsInput,
): Promise<void> {
  try {
    const input = normalize(values);
    await mutateLocalData((data) => {
      const asset = data.savings.find((row) => row.id === id);
      if (!asset) throw new AppError('savings/missing', 'Saving record not found.');
      asset.kind = input.kind;
      asset.name = input.name;
      asset.currency = input.currency;
      asset.amountMinor = input.amountMinor;
      asset.grams = input.grams;
      asset.karat = input.karat;
      asset.pricePerGramMinor = input.pricePerGramMinor;
      asset.originalBaseValueMinor = input.originalBaseValueMinor;
      asset.originalBaseCurrency = input.originalBaseCurrency;
      asset.place = input.place;
      asset.notes = input.notes;
      asset.updatedAt = Date.now();
    }, ['savings']);
  } catch (error) {
    throw toAppError(error, 'Unable to update this saving record');
  }
}

export async function deleteSavingsAsset(id: string): Promise<void> {
  try {
    await mutateLocalData((data) => {
      const index = data.savings.findIndex((row) => row.id === id);
      if (index === -1) throw new AppError('savings/missing', 'Saving record not found.');
      data.savings.splice(index, 1);
    }, ['savings']);
  } catch (error) {
    throw toAppError(error, 'Unable to delete this saving record');
  }
}
