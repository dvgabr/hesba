import { z } from 'zod';

import {
  CURRENCIES,
  ZAKAT_ASSET_TYPES,
  ZAKAT_COLLECTABILITY,
  ZAKAT_INVESTMENT_KINDS,
  ZAKAT_LIABILITY_DEDUCTIONS,
  ZAKAT_LIABILITY_TYPES,
  ZAKAT_NISAB_STANDARDS,
  ZAKAT_PAYMENT_METHODS,
  ZAKAT_RECIPIENT_CATEGORIES,
  ZAKAT_SCHEDULING_MODES,
} from '@/types';
import { MONEY_TEXT, QUANTITY_TEXT, normalizeNumericInput } from '@/utils/input';
import { isValidIsoDate } from '@/utils/dates';
import { toMinor } from '@/utils/money';

const optionalDate = z
  .string()
  .trim()
  .refine((value) => value === '' || isValidIsoDate(value), 'Enter a valid date as YYYY-MM-DD')
  .optional()
  .or(z.literal(''))
  .transform((value) => value || undefined);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .or(z.literal(''))
    .transform((value) => value || undefined);

const positiveMoney = z
  .string()
  .transform(normalizeNumericInput)
  .refine((value) => MONEY_TEXT.test(value), 'Enter a valid amount')
  .transform(Number)
  .refine((value) => Number.isFinite(value) && value > 0, 'Amount must be greater than zero');

const optionalMoney = z
  .string()
  .transform(normalizeNumericInput)
  .refine((value) => value === '' || MONEY_TEXT.test(value), 'Enter a valid amount')
  .transform((value) => (value === '' ? undefined : Number(value)));

export const assetFormSchema = z
  .object({
    type: z.enum(ZAKAT_ASSET_TYPES),
    name: z.string().trim().min(2, 'Enter an asset name').max(200),
    currency: z.enum(CURRENCIES),
    /** Amount in `currency`; converted with `fxRate` when the currency differs. */
    amount: z
      .string()
      .transform(normalizeNumericInput)
      .refine((value) => value === '' || MONEY_TEXT.test(value), 'Enter a valid amount'),
    fxRate: z
      .string()
      .transform(normalizeNumericInput)
      .refine(
        (value) => value === '' || /^\d+(?:\.\d{1,6})?$/.test(value),
        'Enter a valid exchange rate',
      ),
    grams: z.string().transform(normalizeNumericInput),
    karat: z.string().transform(normalizeNumericInput),
    purity: z.string().transform(normalizeNumericInput),
    /** 24k gold price per gram; keeps every gold holding out of a zero value. */
    pricePerGram: z
      .string()
      .transform(normalizeNumericInput)
      .refine((value) => value === '' || MONEY_TEXT.test(value), 'Enter a valid price'),
    investmentKind: z.enum(ZAKAT_INVESTMENT_KINDS),
    collectability: z.enum(ZAKAT_COLLECTABILITY),
    debtor: optionalText(120),
    expectedCollectionDate: optionalDate,
    isZakatable: z.boolean(),
    notes: optionalText(2000),
  })
  .superRefine((value, context) => {
    const amount = value.amount === '' ? undefined : toPositiveMinor(value.amount);
    const fxRate = value.fxRate === '' ? undefined : Number(value.fxRate);

    if (value.type === 'gold') {
      if (!QUANTITY_TEXT.test(value.grams) || Number(value.grams) <= 0) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['grams'],
          message: 'Enter the gold weight in grams',
        });
      }
      const karat = Number(value.karat);
      if (!Number.isInteger(karat) || karat < 1 || karat > 24) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['karat'],
          message: 'Karat must be between 1 and 24',
        });
      }
      if (!MONEY_TEXT.test(value.pricePerGram) || Number(value.pricePerGram) <= 0) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['pricePerGram'],
          message: 'Enter the gold price per gram',
        });
      }
      return;
    }

    if (value.type === 'silver') {
      if (!QUANTITY_TEXT.test(value.grams) || Number(value.grams) <= 0) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['grams'],
          message: 'Enter the silver weight in grams',
        });
      }
      const purity = Number(value.purity);
      if (!Number.isFinite(purity) || purity <= 0 || purity > 1) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['purity'],
          message: 'Purity must be between 0 and 1',
        });
      }
      return;
    }

    if (value.type === 'personal') return;

    if (amount === undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['amount'],
        message: 'Enter an amount greater than zero',
      });
    }

    if (fxRate !== undefined && (!Number.isFinite(fxRate) || fxRate <= 0)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['fxRate'],
        message: 'Enter a valid exchange rate',
      });
    }
  });

export type AssetFormInput = z.input<typeof assetFormSchema>;
export type AssetFormValues = z.output<typeof assetFormSchema>;

export const liabilityFormSchema = z
  .object({
    description: z.string().trim().min(2, 'Enter a description').max(200),
    type: z.enum(ZAKAT_LIABILITY_TYPES),
    total: positiveMoney,
    due: z
      .string()
      .transform(normalizeNumericInput)
      .refine((value) => MONEY_TEXT.test(value), 'Enter a valid amount')
      .transform(Number),
    dueDate: optionalDate,
    notes: optionalText(2000),
  })
  .superRefine((value, context) => {
    if (!Number.isFinite(value.due) || value.due < 0) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['due'],
        message: 'Enter a valid amount',
      });
      return;
    }
    if (value.due > value.total) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['due'],
        message: 'The due amount cannot exceed the total',
      });
    }
  });

export type LiabilityFormInput = z.input<typeof liabilityFormSchema>;
export type LiabilityFormValues = z.output<typeof liabilityFormSchema>;

export const paymentFormSchema = z.object({
  cycleId: z.string().min(1, 'Choose a Zakat cycle'),
  amount: positiveMoney,
  paymentDate: z
    .string()
    .trim()
    .refine((value) => isValidIsoDate(value), 'Enter a valid date as YYYY-MM-DD'),
  recipientName: optionalText(120),
  recipientCategory: z.enum(ZAKAT_RECIPIENT_CATEGORIES).optional().or(z.literal('')),
  paymentMethod: z.enum(ZAKAT_PAYMENT_METHODS),
  notes: optionalText(2000),
  advance: z.boolean(),
});

export type PaymentFormInput = z.input<typeof paymentFormSchema>;
export type PaymentFormValues = z.output<typeof paymentFormSchema>;

export const profileFormSchema = z.object({
  schedulingMode: z.enum(ZAKAT_SCHEDULING_MODES),
  calendar: z.enum(['hijri', 'gregorian']),
  fixedHijriMonth: z.string(),
  fixedHijriDay: z.string(),
  nisabReachedDate: optionalDate,
  hawlStartDate: optionalDate,
  manualDueDate: optionalDate,
  nisabStandard: z.enum(ZAKAT_NISAB_STANDARDS),
  nisabGoldGrams: z
    .string()
    .transform(normalizeNumericInput)
    .refine((value) => /^\d+(?:\.\d{1,2})?$/.test(value), 'Enter the gold Nisab in grams')
    .transform(Number),
  nisabSilverGrams: z
    .string()
    .transform(normalizeNumericInput)
    .refine((value) => /^\d+(?:\.\d{1,2})?$/.test(value), 'Enter the silver Nisab in grams')
    .transform(Number),
  goldPrice: optionalMoney,
  silverPrice: optionalMoney,
  liabilityDeduction: z.enum(ZAKAT_LIABILITY_DEDUCTIONS),
  longTermInvestments: z.enum(['include', 'exclude']),
  doubtfulReceivables: z.enum(['include', 'exclude']),
  hawlContinuity: z.enum(['start_and_end', 'continuous']),
  reminders: z.object({
    nisabReached: z.boolean(),
    hawlStarted: z.boolean(),
    days30: z.boolean(),
    days7: z.boolean(),
    dueDay: z.boolean(),
    unpaidBalance: z.boolean(),
    partialPayment: z.boolean(),
    annualAssetReview: z.boolean(),
  }),
});

export type ProfileFormInput = z.input<typeof profileFormSchema>;
export type ProfileFormValues = z.output<typeof profileFormSchema>;

/** Converts validated money text to minor units without throwing. */
export function toPositiveMinor(value: string): number | undefined {
  if (!MONEY_TEXT.test(value)) return undefined;
  try {
    const minor = toMinor(value);
    return minor > 0 ? minor : undefined;
  } catch {
    return undefined;
  }
}
