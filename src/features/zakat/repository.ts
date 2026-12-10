import { AppError, toAppError } from '@/services/errors';
import { mutateLocalData, watchLocalRows, type LocalData } from '@/services/local/db';
import { usePreferencesStore } from '@/store/preferences';
import { createId } from '@/utils/id';
import {
  ZAKAT_ASSET_TYPES,
  ZAKAT_COLLECTABILITY,
  ZAKAT_INVESTMENT_KINDS,
  ZAKAT_LIABILITY_TYPES,
  ZAKAT_PAYMENT_METHODS,
  ZAKAT_RECIPIENT_CATEGORIES,
  type CurrencyCode,
  type SavingsAsset,
  type ZakatAsset,
  type ZakatAuditAction,
  type ZakatAuditLog,
  type ZakatCycle,
  type ZakatEntityType,
  type ZakatLiability,
  type ZakatPayment,
  type ZakatPaymentMethod,
  type ZakatPolicy,
  type ZakatProfile,
  type ZakatRecipientCategory,
  type ZakatReminderSettings,
  type ZakatState,
} from '@/types';
import {
  savingsGoldPriceMinor,
  savingsToZakatAsset,
} from './savings';
import {
  calculateZakat,
  createDefaultZakatState,
  cycleWithPayments,
  deriveCycleStatus,
  isValidDateString,
  isoToHijri,
  normalizeZakatState,
  resolveSchedule,
  todayIso,
  ZAKAT_POLICY_VERSION,
} from './calculations';

const MAX_AUDIT_LOGS = 500;

/** No data has been entered yet, so the currency is still a free choice. */
function hasZakatRecords(state: ZakatState): boolean {
  return (
    state.assets.length > 0 ||
    state.liabilities.length > 0 ||
    state.cycles.length > 0 ||
    state.payments.length > 0
  );
}

/** The Zakat document, or defaults when the feature has never been used. */
export function selectZakat(data: LocalData, currency?: CurrencyCode): ZakatState {
  const row = data.zakat?.[0];
  if (!row) return createDefaultZakatState(Date.now(), currency);
  const state = normalizeZakatState(row);
  // Before any record exists the profile follows the app currency, matching
  // `ensureState`, so a read never shows a currency Settings has moved away from.
  if (currency && !hasZakatRecords(state)) state.profile.currency = currency;
  return state;
}

export function watchZakat(
  listener: (state: ZakatState) => void,
  onError?: (error: unknown) => void,
): () => void {
  return watchLocalRows(
    (data) => (data.zakat?.length ? [data.zakat[0]] : []),
    (rows) => listener(rows[0] ? normalizeZakatState(rows[0]) : createDefaultZakatState()),
    onError,
  );
}

function ensureState(data: LocalData): ZakatState {
  const existing = data.zakat?.[0];
  if (existing) {
    // Kept in step with Settings until the first asset or liability is saved.
    if (!hasZakatRecords(existing)) {
      existing.profile.currency = usePreferencesStore.getState().currency;
    }
    return existing;
  }
  // The feature has never been used, so it inherits the currency the rest of
  // the app is using. Once a record exists the currency is locked in Settings.
  const state = createDefaultZakatState(Date.now(), usePreferencesStore.getState().currency);
  data.zakat = [state];
  return state;
}

function serialized(value: unknown): string | undefined {
  try {
    return JSON.stringify(value);
  } catch {
    return undefined;
  }
}

function audit(
  state: ZakatState,
  entityType: ZakatEntityType,
  entityId: string,
  action: ZakatAuditAction,
  previousValue?: unknown,
  newValue?: unknown,
): void {
  if (!Array.isArray(state.auditLogs)) state.auditLogs = [];
  state.auditLogs.unshift({
    id: createId(),
    entityType,
    entityId,
    action,
    previousValue: serialized(previousValue),
    newValue: serialized(newValue),
    createdAt: Date.now(),
  });
  if (state.auditLogs.length > MAX_AUDIT_LOGS) state.auditLogs.length = MAX_AUDIT_LOGS;
}

function requireText(value: unknown, message: string, min = 1, max = 200): string {
  if (typeof value !== 'string') throw new AppError('zakat/invalid', message);
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) {
    throw new AppError('zakat/invalid', message);
  }
  return trimmed;
}

function requirePositiveMinor(value: unknown, message: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new AppError('zakat/invalid', message);
  }
  return value;
}

function optionalText(value: string | undefined, max = 2000): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

function optionalDate(value: string | undefined, field: string): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  if (!isValidDateString(trimmed)) {
    throw new AppError('zakat/invalid-date', `Enter a valid ${field} as YYYY-MM-DD`);
  }
  return trimmed;
}

function isCurrency(value: unknown): value is CurrencyCode {
  return value === 'EGP' || value === 'USD' || value === 'SAR';
}

/* ------------------------------------------------------------------ profile */

export interface ZakatProfileUpdate {
  schedulingMode?: ZakatProfile['schedulingMode'];
  calendar?: ZakatProfile['calendar'];
  policy?: Partial<ZakatPolicy>;
  fixedHijriMonth?: number;
  fixedHijriDay?: number;
  nisabReachedDate?: string | null;
  hawlStartDate?: string | null;
  manualDueDate?: string | null;
  goldPricePerGramMinor?: number;
  silverPricePerGramMinor?: number;
  pricesSource?: ZakatProfile['pricesSource'];
  reminders?: Partial<ZakatReminderSettings>;
  currency?: CurrencyCode;
}

export async function updateZakatProfile(
  uid: string,
  update: ZakatProfileUpdate,
): Promise<void> {
  try {
    await mutateLocalData((data) => {
      const state = ensureState(data);
      const before = { ...state.profile };
      const {
        policy,
        reminders,
        nisabReachedDate,
        hawlStartDate,
        manualDueDate,
        ...rest
      } = update;
      const next: ZakatProfile = {
        ...state.profile,
        ...rest,
        policy: { ...state.profile.policy, ...(policy ?? {}) },
        reminders: { ...state.profile.reminders, ...(reminders ?? {}) },
        updatedAt: Date.now(),
      };
      if (nisabReachedDate === null) next.nisabReachedDate = undefined;
      else if (nisabReachedDate !== undefined) next.nisabReachedDate = nisabReachedDate;
      if (hawlStartDate === null) next.hawlStartDate = undefined;
      else if (hawlStartDate !== undefined) next.hawlStartDate = hawlStartDate;
      if (manualDueDate === null) next.manualDueDate = undefined;
      else if (manualDueDate !== undefined) next.manualDueDate = manualDueDate;

      if (next.schedulingMode !== 'fixed' && next.schedulingMode !== 'dynamic' && next.schedulingMode !== 'manual') {
        throw new AppError('zakat/invalid', 'Choose a scheduling mode');
      }
      if (next.calendar !== 'hijri' && next.calendar !== 'gregorian') {
        throw new AppError('zakat/invalid', 'Choose a calendar');
      }
      if (
        next.fixedHijriMonth !== undefined &&
        (!Number.isInteger(next.fixedHijriMonth) || next.fixedHijriMonth < 1 || next.fixedHijriMonth > 12)
      ) {
        throw new AppError('zakat/invalid', 'Choose a Hijri month');
      }
      if (
        next.fixedHijriDay !== undefined &&
        (!Number.isInteger(next.fixedHijriDay) || next.fixedHijriDay < 1 || next.fixedHijriDay > 30)
      ) {
        throw new AppError('zakat/invalid', 'Choose a Hijri day');
      }
      next.nisabReachedDate = optionalDate(next.nisabReachedDate, 'Nisab date');
      next.hawlStartDate = optionalDate(next.hawlStartDate, 'Hawl start date');
      next.manualDueDate = optionalDate(next.manualDueDate, 'due date');
      if (
        next.goldPricePerGramMinor !== undefined &&
        (!Number.isInteger(next.goldPricePerGramMinor) || next.goldPricePerGramMinor < 0)
      ) {
        throw new AppError('zakat/invalid', 'Enter a valid gold price');
      }
      if (
        next.silverPricePerGramMinor !== undefined &&
        (!Number.isInteger(next.silverPricePerGramMinor) || next.silverPricePerGramMinor < 0)
      ) {
        throw new AppError('zakat/invalid', 'Enter a valid silver price');
      }
      if (update.goldPricePerGramMinor !== undefined || update.silverPricePerGramMinor !== undefined) {
        next.pricesUpdatedAt = Date.now();
      }
      if (update.currency && !isCurrency(update.currency)) {
        throw new AppError('zakat/invalid', 'Choose a currency');
      }
      state.profile = next;
      audit(
        state,
        'profile',
        state.id,
        update.goldPricePerGramMinor !== undefined || update.silverPricePerGramMinor !== undefined
          ? 'prices_updated'
          : 'settings_updated',
        before,
        next,
      );
      // Mark the caller as the author through the activity trail's shape.
      void uid;
    }, ['zakat']);
  } catch (error) {
    throw toAppError(error, 'Unable to save Zakat settings');
  }
}

/* -------------------------------------------------------------------- assets */

export interface ZakatAssetInput {
  name: string;
  type: ZakatAsset['type'];
  currency?: CurrencyCode;
  valueMinor: number;
  originalAmountMinor?: number;
  fxRate?: number;
  grams?: number;
  karat?: number;
  purity?: number;
  investmentKind?: ZakatAsset['investmentKind'];
  collectability?: ZakatAsset['collectability'];
  debtor?: string;
  expectedCollectionDate?: string;
  isZakatable?: boolean;
  notes?: string;
}

function normalizeAsset(state: ZakatState, input: ZakatAssetInput): Omit<ZakatAsset, 'id' | 'createdAt' | 'updatedAt'> {
  const name = requireText(input.name, 'Enter an asset name', 2, 200);
  if (!ZAKAT_ASSET_TYPES.includes(input.type)) {
    throw new AppError('zakat/invalid', 'Choose an asset type');
  }
  const currency = input.currency ?? state.profile.currency;
  if (!isCurrency(currency)) throw new AppError('zakat/invalid', 'Choose a currency');

  const base: Omit<ZakatAsset, 'id' | 'createdAt' | 'updatedAt'> = {
    name,
    type: input.type,
    currency,
    valueMinor: Number.isFinite(input.valueMinor) ? Math.max(0, Math.round(input.valueMinor)) : 0,
    originalAmountMinor:
      input.originalAmountMinor && Number.isInteger(input.originalAmountMinor)
        ? Math.max(0, input.originalAmountMinor)
        : undefined,
    fxRate:
      input.fxRate && Number.isFinite(input.fxRate) && input.fxRate > 0 ? input.fxRate : undefined,
    grams: input.grams && Number.isFinite(input.grams) && input.grams > 0 ? input.grams : undefined,
    karat: input.karat,
    purity: input.purity,
    investmentKind: input.investmentKind,
    collectability: input.collectability,
    debtor: optionalText(input.debtor, 120),
    expectedCollectionDate: optionalDate(input.expectedCollectionDate, 'collection date'),
    isZakatable: input.isZakatable !== false,
    notes: optionalText(input.notes),
  };

  if (input.type === 'gold') {
    if (!base.grams) throw new AppError('zakat/invalid', 'Enter the gold weight in grams');
    const karat = input.karat;
    if (karat === undefined || !Number.isInteger(karat) || karat < 1 || karat > 24) {
      throw new AppError('zakat/invalid', 'Gold karat must be between 1 and 24');
    }
    base.karat = karat;
    const price = state.profile.goldPricePerGramMinor;
    if (price > 0) {
      base.valueMinor = Math.round(base.grams * (karat / 24) * price);
    }
    // A holding worth nothing would silently vanish from the totals, so gold
    // must carry either a usable price or an explicit recorded value.
    if (base.valueMinor <= 0) {
      throw new AppError('zakat/invalid', 'Enter the gold price per gram or its value');
    }
    // The recorded value stays as a fallback for a device with no gold price.
    base.investmentKind = undefined;
    base.collectability = undefined;
  } else if (input.type === 'silver') {
    if (!base.grams) throw new AppError('zakat/invalid', 'Enter the silver weight in grams');
    const purity = input.purity ?? 0.999;
    if (!Number.isFinite(purity) || purity <= 0 || purity > 1) {
      throw new AppError('zakat/invalid', 'Silver purity must be between 0 and 1');
    }
    base.purity = purity;
    const price = state.profile.silverPricePerGramMinor;
    if (price > 0) {
      base.valueMinor = Math.round(base.grams * purity * price);
    }
    base.investmentKind = undefined;
    base.collectability = undefined;
    base.karat = undefined;
  } else {
    base.grams = undefined;
    base.karat = undefined;
    base.purity = undefined;
  }

  if (input.type === 'investment') {
    if (!input.investmentKind || !ZAKAT_INVESTMENT_KINDS.includes(input.investmentKind)) {
      throw new AppError('zakat/invalid', 'Choose how the investment is held');
    }
    base.investmentKind = input.investmentKind;
  } else {
    base.investmentKind = undefined;
  }

  if (input.type === 'receivable') {
    if (!input.collectability || !ZAKAT_COLLECTABILITY.includes(input.collectability)) {
      throw new AppError('zakat/invalid', 'Choose the collection status');
    }
    base.collectability = input.collectability;
  } else {
    base.collectability = undefined;
  }

  if (input.type !== 'personal' && base.valueMinor <= 0) {
    throw new AppError('zakat/invalid', 'Enter a value greater than zero');
  }

  return base;
}

export async function createZakatAsset(uid: string, input: ZakatAssetInput): Promise<string> {
  try {
    const id = createId();
    await mutateLocalData((data) => {
      const state = ensureState(data);
      const asset = normalizeAsset(state, input);
      const now = Date.now();
      state.assets.push({ ...asset, id, createdAt: now, updatedAt: now });
      audit(state, 'asset', id, 'created', undefined, asset);
      void uid;
    }, ['zakat']);
    return id;
  } catch (error) {
    throw toAppError(error, 'Unable to save this asset');
  }
}

export async function updateZakatAsset(
  uid: string,
  id: string,
  input: ZakatAssetInput,
): Promise<void> {
  try {
    await mutateLocalData((data) => {
      const state = ensureState(data);
      const asset = state.assets.find((row) => row.id === id);
      if (!asset) throw new AppError('zakat/missing', 'Asset not found.');
      const before = { ...asset };
      const next = normalizeAsset(state, input);
      // The Savings link survives local edits, so a later sync still knows
      // which record this copy belongs to.
      Object.assign(asset, next, {
        id,
        savingsId: before.savingsId,
        savingsUpdatedAt: before.savingsUpdatedAt,
        createdAt: asset.createdAt,
        updatedAt: Date.now(),
      });
      audit(state, 'asset', id, 'updated', before, asset);
      void uid;
    }, ['zakat']);
  } catch (error) {
    throw toAppError(error, 'Unable to update this asset');
  }
}

export async function deleteZakatAsset(uid: string, id: string): Promise<void> {
  try {
    await mutateLocalData((data) => {
      const state = ensureState(data);
      const index = state.assets.findIndex((row) => row.id === id);
      if (index === -1) throw new AppError('zakat/missing', 'Asset not found.');
      const removed = state.assets[index];
      state.assets.splice(index, 1);
      // Deleting the Zakat copy must not touch the Savings record, and the
      // next sync must not bring it back.
      if (removed?.savingsId) {
        const ignored = new Set(state.profile.ignoredSavingsIds ?? []);
        ignored.add(removed.savingsId);
        state.profile.ignoredSavingsIds = [...ignored];
      }
      audit(state, 'asset', id, 'deleted', removed, undefined);
      void uid;
    }, ['zakat']);
  } catch (error) {
    throw toAppError(error, 'Unable to delete this asset');
  }
}

/* ------------------------------------------------------------- savings sync */

export interface SavingsSyncResult {
  added: number;
  updated: number;
  removed: number;
  /** True when the profile gold price was seeded from a Savings gold record. */
  priceSeeded: boolean;
}

export interface SavingsSyncOptions {
  /**
   * Current value of each Savings record in the Zakat base currency, keyed by
   * its id. The screen passes the same valuation it shows on the Savings tab.
   */
  values?: Readonly<Record<string, number>>;
  /** 24k gram price to seed the profile with when it has none. */
  goldPricePerGramMinor?: number;
}

/**
 * Copies Savings records into Zakat holdings.
 *
 * The direction is one-way: Savings is never written. New records are added,
 * linked copies are overwritten with the current Savings values, and linked
 * copies whose Savings record was deleted are removed. Manual Zakat holdings
 * (no `savingsId`) and records the user deleted on purpose are left alone.
 */
export async function syncZakatAssetsFromSavings(
  uid: string,
  savings: readonly SavingsAsset[],
  options: SavingsSyncOptions = {},
): Promise<SavingsSyncResult> {
  try {
    let result: SavingsSyncResult = { added: 0, updated: 0, removed: 0, priceSeeded: false };
    await mutateLocalData((data) => {
      const state = ensureState(data);
      const now = Date.now();
      const ignored = new Set(state.profile.ignoredSavingsIds ?? []);
      const linked = new Map<string, ZakatAsset>();
      for (const asset of state.assets) {
        if (asset.savingsId) linked.set(asset.savingsId, asset);
      }

      for (const record of savings) {
        if (ignored.has(record.id)) continue;
        const seed = savingsToZakatAsset(record, state.profile.currency, options.values?.[record.id]);
        const copy = linked.get(record.id);
        if (!copy) {
          state.assets.push({
            ...seed,
            id: createId(),
            isZakatable: true,
            createdAt: now,
            updatedAt: now,
          });
          result.added += 1;
          continue;
        }
        copy.name = seed.name;
        copy.type = seed.type;
        copy.currency = seed.currency;
        copy.valueMinor = seed.valueMinor;
        copy.grams = seed.grams;
        copy.karat = seed.karat;
        copy.notes = seed.notes;
        copy.savingsUpdatedAt = seed.savingsUpdatedAt;
        copy.isZakatable = copy.isZakatable !== false;
        copy.updatedAt = now;
        result.updated += 1;
      }

      const savingsIds = new Set(savings.map((record) => record.id));
      const kept: ZakatAsset[] = [];
      for (const asset of state.assets) {
        if (asset.savingsId && !savingsIds.has(asset.savingsId) && !ignored.has(asset.savingsId)) {
          ignoreSavingsId(state, asset.savingsId);
          result.removed += 1;
          continue;
        }
        kept.push(asset);
      }
      if (kept.length !== state.assets.length) state.assets = kept;

      // Nothing left in Savings should stay ignored, so a re-created record is
      // imported again instead of being suppressed forever.
      if (state.profile.ignoredSavingsIds?.length) {
        state.profile.ignoredSavingsIds = state.profile.ignoredSavingsIds.filter((id) =>
          savingsIds.has(id),
        );
      }

      const seedPrice = options.goldPricePerGramMinor ?? savingsGoldPriceMinor(savings);
      if (state.profile.goldPricePerGramMinor === 0 && seedPrice && seedPrice > 0) {
        state.profile.goldPricePerGramMinor = seedPrice;
        state.profile.pricesUpdatedAt = now;
        result.priceSeeded = true;
      }

      if (result.added || result.updated || result.removed || result.priceSeeded) {
        audit(state, 'profile', state.id, 'settings_updated', undefined, {
          source: 'savings',
          added: result.added,
          updated: result.updated,
          removed: result.removed,
          priceSeeded: result.priceSeeded,
        });
      }
      void uid;
    }, ['zakat']);
    return result;
  } catch (error) {
    throw toAppError(error, 'Unable to sync the savings into Zakat');
  }
}

function ignoreSavingsId(state: ZakatState, savingsId: string): void {
  const ignored = new Set(state.profile.ignoredSavingsIds ?? []);
  ignored.add(savingsId);
  state.profile.ignoredSavingsIds = [...ignored];
}

/* --------------------------------------------------------------- liabilities */

export interface ZakatLiabilityInput {
  description: string;
  type: ZakatLiability['type'];
  totalMinor: number;
  dueMinor: number;
  dueDate?: string;
  notes?: string;
}

function normalizeLiability(input: ZakatLiabilityInput): Omit<ZakatLiability, 'id' | 'createdAt' | 'updatedAt'> {
  const description = requireText(input.description, 'Enter a description', 2, 200);
  if (!ZAKAT_LIABILITY_TYPES.includes(input.type)) {
    throw new AppError('zakat/invalid', 'Choose a liability type');
  }
  const total = requirePositiveMinor(input.totalMinor, 'Enter a valid total amount');
  if (
    typeof input.dueMinor !== 'number' ||
    !Number.isInteger(input.dueMinor) ||
    input.dueMinor < 0 ||
    input.dueMinor > total
  ) {
    throw new AppError('zakat/invalid', 'The due amount cannot exceed the total');
  }
  return {
    description,
    type: input.type,
    totalMinor: total,
    dueMinor: input.dueMinor,
    dueDate: optionalDate(input.dueDate, 'due date'),
    notes: optionalText(input.notes),
  };
}

export async function createZakatLiability(
  uid: string,
  input: ZakatLiabilityInput,
): Promise<string> {
  try {
    const id = createId();
    await mutateLocalData((data) => {
      const state = ensureState(data);
      const liability = normalizeLiability(input);
      const now = Date.now();
      state.liabilities.push({ ...liability, id, createdAt: now, updatedAt: now });
      audit(state, 'liability', id, 'created', undefined, liability);
      void uid;
    }, ['zakat']);
    return id;
  } catch (error) {
    throw toAppError(error, 'Unable to save this liability');
  }
}

export async function updateZakatLiability(
  uid: string,
  id: string,
  input: ZakatLiabilityInput,
): Promise<void> {
  try {
    await mutateLocalData((data) => {
      const state = ensureState(data);
      const liability = state.liabilities.find((row) => row.id === id);
      if (!liability) throw new AppError('zakat/missing', 'Liability not found.');
      const before = { ...liability };
      const next = normalizeLiability(input);
      Object.assign(liability, next, { id, createdAt: liability.createdAt, updatedAt: Date.now() });
      audit(state, 'liability', id, 'updated', before, liability);
      void uid;
    }, ['zakat']);
  } catch (error) {
    throw toAppError(error, 'Unable to update this liability');
  }
}

export async function deleteZakatLiability(uid: string, id: string): Promise<void> {
  try {
    await mutateLocalData((data) => {
      const state = ensureState(data);
      const index = state.liabilities.findIndex((row) => row.id === id);
      if (index === -1) throw new AppError('zakat/missing', 'Liability not found.');
      const [removed] = state.liabilities.splice(index, 1);
      audit(state, 'liability', id, 'deleted', removed, undefined);
      void uid;
    }, ['zakat']);
  } catch (error) {
    throw toAppError(error, 'Unable to delete this liability');
  }
}

/* ------------------------------------------------------------------- cycles */

export interface ZakatCycleInput {
  dueDate?: string;
  startDate?: string;
  notes?: string;
  /** Explicit correction of an archived cycle. */
  correctionOf?: string;
}

function cycleSnapshot(
  state: ZakatState,
  then: string,
): {
  breakdown: ReturnType<typeof calculateZakat>;
  dueDate: string;
  startDate: string;
  hijri: ReturnType<typeof isoToHijri>;
} {
  const schedule = resolveSchedule(state.profile, then);
  const breakdown = calculateZakat({
    assets: state.assets,
    liabilities: state.liabilities,
    policy: state.profile.policy,
    goldPricePerGramMinor: state.profile.goldPricePerGramMinor,
    silverPricePerGramMinor: state.profile.silverPricePerGramMinor,
  });
  const dueDate = schedule.dueDate;
  if (!dueDate) {
    throw new AppError('zakat/no-schedule', 'Set a Hawl start date or a fixed Zakat date first.');
  }
  return {
    breakdown,
    dueDate,
    startDate: schedule.startDate ?? then,
    hijri: isoToHijri(dueDate),
  };
}

/**
 * Confirms a cycle from the current state. The stored cycle is a full snapshot:
 * later asset, liability or price changes do not alter it.
 */
export async function confirmZakatCycle(uid: string, input: ZakatCycleInput = {}): Promise<string> {
  try {
    const id = createId();
    await mutateLocalData((data) => {
      const state = ensureState(data);
      const today = todayIso();
      const snapshot = cycleSnapshot(state, today);
      const dueDate = optionalDate(input.dueDate, 'due date') ?? snapshot.dueDate;
      const startDate = optionalDate(input.startDate, 'start date') ?? snapshot.startDate;
      const hijri = isoToHijri(dueDate);

      const duplicate = state.cycles.find(
        (cycle) => cycle.dueDate === dueDate && cycle.archivedAt === undefined && cycle.correctionOf === undefined,
      );
      if (duplicate && !input.correctionOf) {
        throw new AppError('zakat/duplicate-cycle', 'A Zakat cycle already exists for this date.');
      }

      if (!snapshot.breakdown.canCalculate) {
        throw new AppError(
          'zakat/nisab-price',
          'Set a gold or silver price so the Nisab can be calculated.',
        );
      }

      const now = Date.now();
      const totalDue = snapshot.breakdown.totalZakatDueMinor;
      const assetSnapshot = state.assets.map((asset) => {
        const line = snapshot.breakdown.assets.find((row) => row.assetId === asset.id);
        return {
          assetId: asset.id,
          name: asset.name,
          type: asset.type,
          valueMinor: line?.valueMinor ?? 0,
          included: line?.included ?? false,
          reason: line?.reason ?? 'invalid_value',
          currency: asset.currency,
          grams: asset.grams,
          karat: asset.karat,
          purity: asset.purity,
          investmentKind: asset.investmentKind,
          collectability: asset.collectability,
        };
      });
      const liabilitySnapshot = state.liabilities.map((liability) => {
        const line = snapshot.breakdown.liabilities.find((row) => row.liabilityId === liability.id);
        return {
          liabilityId: liability.id,
          description: liability.description,
          amountMinor: line?.amountMinor ?? 0,
          deducted: line?.deducted ?? false,
          reason: line?.reason ?? 'not_deducted',
          type: liability.type,
          totalMinor: liability.totalMinor,
          dueMinor: liability.dueMinor,
        };
      });

      const cycle: ZakatCycle = {
        id,
        startDate,
        dueDate,
        hijriYear: hijri.year,
        hijriMonth: hijri.month,
        hijriDay: hijri.day,
        nisabStandard: snapshot.breakdown.nisabStandard,
        nisabValueMinor: snapshot.breakdown.nisabValueMinor,
        goldPricePerGramMinor: state.profile.goldPricePerGramMinor,
        silverPricePerGramMinor: state.profile.silverPricePerGramMinor,
        totalAssetsMinor: snapshot.breakdown.totalAssetsMinor,
        eligibleAssetsMinor: snapshot.breakdown.eligibleAssetsMinor,
        excludedAssetsMinor: snapshot.breakdown.excludedAssetsMinor,
        applicableLiabilitiesMinor: snapshot.breakdown.applicableLiabilitiesMinor,
        netZakatableWealthMinor: snapshot.breakdown.netZakatableWealthMinor,
        rateBasisPoints: snapshot.breakdown.rateBasisPoints,
        totalZakatDueMinor: totalDue,
        totalPaidMinor: 0,
        remainingMinor: totalDue,
        assetSnapshot,
        liabilitySnapshot,
        breakdown: snapshot.breakdown,
        policySnapshot: { ...state.profile.policy },
        calculationPolicyVersion: ZAKAT_POLICY_VERSION,
        status: deriveCycleStatus({
          dueDate,
          zakatDueMinor: totalDue,
          paidMinor: 0,
          startDate,
          today,
        }),
        confirmedAt: now,
        notes: optionalText(input.notes),
        correctionOf: input.correctionOf,
        createdAt: now,
        updatedAt: now,
      };

      if (input.correctionOf) {
        const original = state.cycles.find((row) => row.id === input.correctionOf);
        if (!original) throw new AppError('zakat/missing', 'Cycle to correct not found.');
        original.archivedAt = now;
        original.status = 'archived';
        original.updatedAt = now;
        audit(state, 'cycle', original.id, 'archived', original, undefined);

        // Money already paid belongs to the obligation, not to the superseded
        // snapshot. Moving the records keeps the corrected cycle's balance and
        // the payment history truthful instead of showing the full amount due.
        for (const payment of state.payments) {
          if (payment.cycleId !== original.id) continue;
          const before = { ...payment };
          payment.cycleId = id;
          payment.updatedAt = now;
          audit(state, 'payment', payment.id, 'updated', before, payment);
        }
        original.totalPaidMinor = 0;
        original.remainingMinor = 0;
      }

      state.cycles.push(cycle);
      applyCycleTotals(state, cycle);
      audit(state, 'cycle', id, 'confirmed', undefined, {
        dueDate,
        totalZakatDueMinor: totalDue,
      });
      void uid;
    }, ['zakat']);
    return id;
  } catch (error) {
    throw toAppError(error, 'Unable to confirm this Zakat cycle');
  }
}

/** Explicit correction: archive the old cycle and confirm a new snapshot. */
export async function correctZakatCycle(
  uid: string,
  cycleId: string,
  input: ZakatCycleInput = {},
): Promise<string> {
  return confirmZakatCycle(uid, { ...input, correctionOf: cycleId });
}

export async function archiveZakatCycle(uid: string, cycleId: string): Promise<void> {
  try {
    await mutateLocalData((data) => {
      const state = ensureState(data);
      const cycle = state.cycles.find((row) => row.id === cycleId);
      if (!cycle) throw new AppError('zakat/missing', 'Cycle not found.');
      if (cycle.archivedAt) return;
      cycle.archivedAt = Date.now();
      cycle.status = 'archived';
      cycle.updatedAt = Date.now();
      audit(state, 'cycle', cycleId, 'archived', cycle, undefined);
      void uid;
    }, ['zakat']);
  } catch (error) {
    throw toAppError(error, 'Unable to archive this cycle');
  }
}

/* ----------------------------------------------------------------- payments */

export interface ZakatPaymentInput {
  cycleId: string;
  amountMinor: number;
  paymentDate?: string;
  recipientName?: string;
  recipientCategory?: ZakatRecipientCategory;
  paymentMethod: ZakatPaymentMethod;
  notes?: string;
  receiptUri?: string;
  advance?: boolean;
}

function normalizePaymentInput(
  state: ZakatState,
  input: ZakatPaymentInput,
  editingId?: string,
): {
  cycle: ZakatCycle;
  payment: Omit<ZakatPayment, 'id' | 'createdAt' | 'updatedAt'>;
  remainingBefore: number;
} {
  const cycle = state.cycles.find((row) => row.id === input.cycleId);
  if (!cycle) throw new AppError('zakat/missing-cycle', 'Choose a Zakat cycle.');
  if (cycle.archivedAt) {
    throw new AppError('zakat/archived-cycle', 'This cycle is archived and cannot receive payments.');
  }
  const amount = requirePositiveMinor(input.amountMinor, 'Enter a valid payment amount');
  if (!ZAKAT_PAYMENT_METHODS.includes(input.paymentMethod)) {
    throw new AppError('zakat/invalid', 'Choose a payment method');
  }
  if (input.recipientCategory && !ZAKAT_RECIPIENT_CATEGORIES.includes(input.recipientCategory)) {
    throw new AppError('zakat/invalid', 'Choose a recipient category');
  }
  const paymentDate = optionalDate(input.paymentDate, 'payment date') ?? todayIso();
  const paidBefore = state.payments
    .filter((payment) => payment.cycleId === cycle.id && payment.id !== editingId)
    .reduce((total, payment) => total + Math.max(0, payment.amountMinor), 0);
  const remainingBefore = Math.max(0, cycle.totalZakatDueMinor - paidBefore);
  return {
    cycle,
    remainingBefore,
    payment: {
      cycleId: cycle.id,
      amountMinor: amount,
      currency: state.profile.currency,
      paymentDate,
      recipientName: optionalText(input.recipientName, 120),
      recipientCategory: input.recipientCategory,
      paymentMethod: input.paymentMethod,
      notes: optionalText(input.notes),
      receiptUri: optionalText(input.receiptUri, 2000),
      advance:
        input.advance ??
        (isValidDateString(paymentDate) && isValidDateString(cycle.dueDate)
          ? paymentDate < cycle.dueDate
          : false),
    },
  };
}

export interface PaymentOptions {
  /** The UI confirms an overpayment with the user, then retries with this set. */
  allowOverpayment?: boolean;
}

function applyCycleTotals(state: ZakatState, cycle: ZakatCycle): void {
  const updated = cycleWithPayments(cycle, state.payments, todayIso());
  cycle.totalPaidMinor = updated.totalPaidMinor;
  cycle.remainingMinor = updated.remainingMinor;
  cycle.status = updated.status;
  cycle.updatedAt = Date.now();
}

export async function recordZakatPayment(
  uid: string,
  input: ZakatPaymentInput,
  options: PaymentOptions = {},
): Promise<string> {
  try {
    const id = createId();
    await mutateLocalData((data) => {
      const state = ensureState(data);
      const normalized = normalizePaymentInput(state, input);
      if (
        !options.allowOverpayment &&
        normalized.payment.amountMinor > normalized.remainingBefore
      ) {
        throw new AppError(
          'zakat/overpayment',
          'This payment is more than the remaining Zakat balance.',
        );
      }
      const now = Date.now();
      state.payments.push({
        ...normalized.payment,
        id,
        createdAt: now,
        updatedAt: now,
      });
      applyCycleTotals(state, normalized.cycle);
      audit(state, 'payment', id, 'payment_recorded', undefined, normalized.payment);
      void uid;
    }, ['zakat']);
    return id;
  } catch (error) {
    throw toAppError(error, 'Unable to record this payment');
  }
}

export async function updateZakatPayment(
  uid: string,
  paymentId: string,
  input: ZakatPaymentInput,
  options: PaymentOptions = {},
): Promise<void> {
  try {
    await mutateLocalData((data) => {
      const state = ensureState(data);
      const payment = state.payments.find((row) => row.id === paymentId);
      if (!payment) throw new AppError('zakat/missing-payment', 'Payment not found.');
      const before = { ...payment };
      const normalized = normalizePaymentInput(state, input, paymentId);
      if (
        !options.allowOverpayment &&
        normalized.payment.amountMinor > normalized.remainingBefore
      ) {
        throw new AppError(
          'zakat/overpayment',
          'This payment is more than the remaining Zakat balance.',
        );
      }
      const previousCycleId = payment.cycleId;
      Object.assign(payment, normalized.payment, {
        id: paymentId,
        createdAt: payment.createdAt,
        updatedAt: Date.now(),
      });
      applyCycleTotals(state, normalized.cycle);
      // Moving a payment to another cycle must recalculate the old one too.
      if (previousCycleId !== normalized.cycle.id) {
        const previousCycle = state.cycles.find((row) => row.id === previousCycleId);
        if (previousCycle) applyCycleTotals(state, previousCycle);
      }
      audit(state, 'payment', paymentId, 'updated', before, payment);
      void uid;
    }, ['zakat']);
  } catch (error) {
    throw toAppError(error, 'Unable to update this payment');
  }
}

export async function deleteZakatPayment(uid: string, paymentId: string): Promise<void> {
  try {
    await mutateLocalData((data) => {
      const state = ensureState(data);
      const index = state.payments.findIndex((row) => row.id === paymentId);
      if (index === -1) throw new AppError('zakat/missing-payment', 'Payment not found.');
      const removed = state.payments[index];
      if (!removed) throw new AppError('zakat/missing-payment', 'Payment not found.');
      state.payments.splice(index, 1);
      const cycle = state.cycles.find((row) => row.id === removed.cycleId);
      if (cycle) applyCycleTotals(state, cycle);
      audit(state, 'payment', paymentId, 'payment_deleted', removed, undefined);
      void uid;
    }, ['zakat']);
  } catch (error) {
    throw toAppError(error, 'Unable to delete this payment');
  }
}

/** Audit entries for one entity, newest first. */
export function auditFor(state: ZakatState, entityType: ZakatEntityType, entityId: string): ZakatAuditLog[] {
  return state.auditLogs.filter(
    (log) => log.entityType === entityType && log.entityId === entityId,
  );
}
