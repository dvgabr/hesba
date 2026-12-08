import { z } from 'zod';
import {
  CURRENCIES,
  DUE_CATEGORIES,
  DUE_TYPES,
  LIST_STATUSES,
  QUANTITY_UNITS,
  SAVINGS_KINDS,
} from '@/types';
import { lineTotalMinor, toMinor } from './money';
import { goldValueMinor } from './savings';

export const displayNameSchema = z
  .string()
  .trim()
  .min(2, 'Name must be at least 2 characters')
  .max(60, 'Name is too long');

export const displayNameFormSchema = z.object({ displayName: displayNameSchema });

export const moneyInputSchema = z
  .string()
  .trim()
  .regex(/^\d+(?:\.\d{1,2})?$/, 'Enter a valid positive amount')
  .transform(toMinor)
  .refine((value) => value > 0, 'Amount must be greater than zero');

export const quantitySchema = z.coerce
  .number()
  .positive('Quantity must be greater than zero')
  .max(100_000, 'Quantity is too large')
  .refine((value) => Number.isFinite(value), 'Quantity must be a number');

export const listFormSchema = z.object({
  name: z.string().trim().min(2, 'List name is required').max(100),
  description: z.string().trim().max(500).optional().or(z.literal('')).transform((value) => value || undefined),
  shoppingDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal(''))
    .transform((value) => value || undefined),
  status: z.enum(LIST_STATUSES),
});

export type ListFormInput = z.input<typeof listFormSchema>;
export type ListFormValues = z.output<typeof listFormSchema>;

export const itemFormSchema = z
  .object({
    productId: z.string().min(1).optional().or(z.literal('')).transform((value) => value || undefined),
    productNameSnapshot: z.string().trim().min(1, 'Product is required').max(120),
    quantity: quantitySchema,
    unit: z.enum(QUANTITY_UNITS),
    customUnit: z.string().trim().min(1).max(40).optional().or(z.literal('')).transform((value) => value || undefined),
    categoryId: z.string().min(1, 'Category is required'),
    notes: z.string().trim().max(400).optional().or(z.literal('')).transform((value) => value || undefined),
  })
  .superRefine((value, context) => {
    if (value.unit === 'other' && !value.customUnit) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customUnit'],
        message: 'Enter a custom unit',
      });
    }
  });

export type ItemFormInput = z.input<typeof itemFormSchema>;
export type ItemFormValues = z.output<typeof itemFormSchema>;

const optionalProductName = z
  .string()
  .trim()
  .max(120)
  .optional()
  .or(z.literal(''))
  .transform((value) => value || undefined);

export const productFormSchema = z
  .object({
    /** Primary name in any script; kept for legacy records and quick creation. */
    name: optionalProductName,
    nameEn: optionalProductName,
    nameAr: optionalProductName,
    categoryId: z.string().min(1, 'Category is required'),
    defaultUnit: z.enum(QUANTITY_UNITS),
    customUnit: z.string().trim().min(1).max(40).optional().or(z.literal('')).transform((value) => value || undefined),
  })
  .superRefine((value, context) => {
    const names = [value.name, value.nameEn, value.nameAr].filter(
      (name): name is string => typeof name === 'string' && name.length > 0,
    );
    if (names.length === 0) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['name'],
        message: 'Enter the product name in English or Arabic',
      });
    } else if (names.every((name) => name.length < 2)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['name'],
        message: 'Product name is too short',
      });
    }

    if (value.defaultUnit === 'other' && !value.customUnit) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customUnit'],
        message: 'Enter a custom unit',
      });
    }
  });

export type ProductFormInput = z.input<typeof productFormSchema>;
export type ProductFormValues = z.output<typeof productFormSchema>;

export const purchaseOutcomeSchema = z.enum(['purchased', 'partially_purchased', 'unavailable']);

export const purchaseFormSchema = z
  .object({
    outcome: purchaseOutcomeSchema,
    quantity: z
      .string()
      .trim()
      .regex(/^\d+(?:\.\d{1,2})?$/, 'Enter a valid quantity')
      .transform(Number)
      .refine((value) => Number.isFinite(value) && value <= 100_000, 'Quantity is too large'),
    unitPrice: z
      .string()
      .trim()
      .regex(/^\d+(?:\.\d{1,2})?$/, 'Enter a valid positive amount')
      .transform(toMinor),
    storeName: z.string().trim().max(100).optional().or(z.literal('')).transform((value) => value || undefined),
    notes: z.string().trim().max(400).optional().or(z.literal('')).transform((value) => value || undefined),
  })
  .superRefine((value, context) => {
    if (value.outcome === 'unavailable') {
      if (value.quantity !== 0) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: ['quantity'], message: 'Unavailable items use quantity 0' });
      }
      if (value.unitPrice !== 0) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: ['unitPrice'], message: 'Unavailable items cannot have a price' });
      }
      return;
    }
    if (value.quantity <= 0) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['quantity'], message: 'Quantity must be greater than zero' });
    }
    if (value.unitPrice <= 0) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['unitPrice'], message: 'Price must be greater than zero' });
    }
  })
  .transform((value) => ({
    ...value,
    /** Derived line total, so screens and repositories agree on the amount. */
    totalPrice: lineTotalMinor(value.unitPrice, value.quantity),
  }));

export type PurchaseFormInput = z.input<typeof purchaseFormSchema>;
export type PurchaseFormValues = z.output<typeof purchaseFormSchema>;

export const categoryFormSchema = z.object({
  name: z.string().trim().min(2).max(60),
  nameEn: z
    .string()
    .trim()
    .max(60)
    .optional()
    .or(z.literal(''))
    .transform((value) => value || undefined),
  nameAr: z
    .string()
    .trim()
    .max(60)
    .optional()
    .or(z.literal(''))
    .transform((value) => value || undefined),
  icon: z.string().min(1),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Use a hex color'),
});

const moneyText = /^\d+(?:\.\d{1,2})?$/;
const gramsText = /^\d+(?:\.\d{1,3})?$/;

function parsedMoney(value: string | undefined): number | undefined {
  if (!value || !moneyText.test(value)) return undefined;
  try {
    const minor = toMinor(value);
    // Zero balances are not useful as a saving record and would make the
    // "is this filled in?" checks ambiguous.
    return minor > 0 ? minor : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Savings split into three practical kinds:
 * - `cash`: physical money at home or in a wallet
 * - `money`: bank accounts and digital wallets
 * - `gold`: jewellery and bullion, valued by weight and price per gram
 *
 * Gold stores the price of one gram at the chosen karat, which is how gold is
 * normally quoted at the counter.
 */
export const savingsFormSchema = z
  .object({
    kind: z.enum(SAVINGS_KINDS),
    name: z.string().trim().min(2, 'Enter a name').max(80, 'Name is too long'),
    currency: z.enum(CURRENCIES),
    amount: z.string().trim().optional().or(z.literal('')),
    grams: z.string().trim().optional().or(z.literal('')),
    karat: z.string().trim().optional().or(z.literal('')),
    pricePerGram: z.string().trim().optional().or(z.literal('')),
    place: z.string().trim().max(80).optional().or(z.literal('')).transform((value) => value || undefined),
    notes: z.string().trim().max(400).optional().or(z.literal('')).transform((value) => value || undefined),
  })
  .superRefine((value, context) => {
    if (value.kind === 'gold') {
      if (!value.grams || !gramsText.test(value.grams) || Number(value.grams) <= 0) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['grams'],
          message: 'Enter the weight in grams',
        });
      }
      const karat = Number(value.karat);
      if (!value.karat || !Number.isInteger(karat) || karat < 1 || karat > 24) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['karat'],
          message: 'Karat must be between 1 and 24',
        });
      }
      if (parsedMoney(value.pricePerGram) === undefined) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['pricePerGram'],
          message: 'Enter a valid price per gram',
        });
      }
      return;
    }

    if (parsedMoney(value.amount) === undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['amount'],
        message: 'Enter a valid amount',
      });
    }
  })
  .transform((value) => {
    const base = {
      kind: value.kind,
      name: value.name,
      currency: value.currency,
      place: value.place,
      notes: value.notes,
    };
    if (value.kind === 'gold') {
      const grams = Number(value.grams);
      const pricePerGramMinor = parsedMoney(value.pricePerGram) ?? 0;
      return {
        ...base,
        grams,
        karat: Number(value.karat),
        pricePerGramMinor,
        amountMinor: goldValueMinor(grams, pricePerGramMinor),
      };
    }
    return {
      ...base,
      grams: undefined,
      karat: undefined,
      pricePerGramMinor: undefined,
      amountMinor: parsedMoney(value.amount) ?? 0,
    };
  });

export type SavingsFormInput = z.input<typeof savingsFormSchema>;
export type SavingsFormValues = z.output<typeof savingsFormSchema>;

const optionalDueDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .or(z.literal(''))
  .transform((value) => value || undefined);

/** Dues record an amount owed either by or to the household. */
export const dueFormSchema = z
  .object({
    type: z.enum(DUE_TYPES),
    person: z.string().trim().min(2, 'Enter a person or entity').max(80),
    amount: moneyInputSchema,
    description: z.string().trim().max(200).optional().or(z.literal('')).transform((value) => value || undefined),
    dueDate: optionalDueDate,
    category: z.enum(DUE_CATEGORIES),
    notes: z.string().trim().max(400).optional().or(z.literal('')).transform((value) => value || undefined),
  })
  .superRefine((value, context) => {
    if (!value.dueDate) return;
    const parsed = new Date(`${value.dueDate}T12:00:00`).getTime();
    if (!Number.isFinite(parsed)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dueDate'],
        message: 'Enter a valid date as YYYY-MM-DD',
      });
    }
  });

export type DueFormInput = z.input<typeof dueFormSchema>;
export type DueFormValues = z.output<typeof dueFormSchema>;

export function firstValidationMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Invalid input';
}
