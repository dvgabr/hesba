import type { Language } from '@/types';

/**
 * The Zod schemas keep short English messages because they are also the
 * developer-facing contract in tests. A screen never shows them raw: every
 * field error goes through `useFieldError()`, which looks the message up here.
 *
 * The table is keyed by the exact schema message, so changing a message in a
 * schema means changing it here too; `validation.test.ts` reads the schema
 * sources and fails when a message has no entry.
 */
export const VALIDATION_MESSAGES: Record<string, { en: string; ar: string }> = {
  'Name must be at least 2 characters': {
    en: 'Name must be at least 2 characters',
    ar: 'الاسم لازم يكون حرفين على الأقل',
  },
  'Name is too long': { en: 'Name is too long', ar: 'الاسم طويل زيادة' },
  'Enter a valid positive amount': {
    en: 'Enter a valid positive amount',
    ar: 'أدخل مبلغاً صحيحاً أكبر من صفر',
  },
  'Amount must be greater than zero': {
    en: 'Amount must be greater than zero',
    ar: 'المبلغ لازم يكون أكبر من صفر',
  },
  'Quantity must be greater than zero': {
    en: 'Quantity must be greater than zero',
    ar: 'الكمية لازم تكون أكبر من صفر',
  },
  'Quantity is too large': { en: 'Quantity is too large', ar: 'الكمية كبيرة زيادة' },
  'Quantity must be a number': { en: 'Quantity must be a number', ar: 'الكمية لازم تكون رقم' },
  'List name is required': { en: 'List name is required', ar: 'اسم القائمة مطلوب' },
  'Enter a valid date as YYYY-MM-DD': {
    en: 'Enter a valid date as YYYY-MM-DD',
    ar: 'أدخل تاريخاً صحيحاً بصيغة YYYY-MM-DD',
  },
  'Product is required': { en: 'Product is required', ar: 'المنتج مطلوب' },
  'Category is required': { en: 'Category is required', ar: 'الفئة مطلوبة' },
  'Enter a custom unit': { en: 'Enter a custom unit', ar: 'أدخل وحدة مخصصة' },
  'Enter the product name in English or Arabic': {
    en: 'Enter the product name in English or Arabic',
    ar: 'أدخل اسم المنتج بالعربي أو الإنجليزي',
  },
  'The name is too short': { en: 'The name is too short', ar: 'الاسم قصير زيادة' },
  'Enter the unit name': { en: 'Enter the unit name', ar: 'أدخل اسم الوحدة' },
  'Other names are too long': {
    en: 'Other names are too long',
    ar: 'الأسماء الأخرى طويلة زيادة',
  },
  'Add up to 20 other names': {
    en: 'Add up to 20 other names',
    ar: 'أضف حتى 20 اسماً آخر',
  },
  'Each other name must be 120 characters or fewer': {
    en: 'Each other name must be 120 characters or fewer',
    ar: 'كل اسم آخر لازم يكون 120 حرفاً أو أقل',
  },
  'Enter a valid quantity': { en: 'Enter a valid quantity', ar: 'أدخل كمية صحيحة' },
  'Unavailable items use quantity 0': {
    en: 'Unavailable items use quantity 0',
    ar: 'الصنف غير المتاح كميته صفر',
  },
  'Unavailable items cannot have a price': {
    en: 'Unavailable items cannot have a price',
    ar: 'الصنف غير المتاح مينفعش يكون له سعر',
  },
  'Price must be greater than zero': {
    en: 'Price must be greater than zero',
    ar: 'السعر لازم يكون أكبر من صفر',
  },
  'Use a hex color': { en: 'Use a hex color', ar: 'استخدم لوناً بصيغة hex' },
  'Enter a name': { en: 'Enter a name', ar: 'أدخل اسماً' },
  'Enter the weight in grams': { en: 'Enter the weight in grams', ar: 'أدخل الوزن بالجرام' },
  'Karat must be between 1 and 24': {
    en: 'Karat must be between 1 and 24',
    ar: 'العيار لازم يكون بين 1 و24',
  },
  'Enter a valid price per gram': {
    en: 'Enter a valid price per gram',
    ar: 'أدخل سعراً صحيحاً للجرام',
  },
  'Enter a valid amount': { en: 'Enter a valid amount', ar: 'أدخل مبلغاً صحيحاً' },
  'Enter a person or entity': { en: 'Enter a person or entity', ar: 'أدخل اسم شخص أو جهة' },
  'Invalid input': { en: 'Invalid input', ar: 'بيانات غير صحيحة' },
  'Enter an asset name': { en: 'Enter an asset name', ar: 'أدخل اسم الأصل' },
  'Enter a valid exchange rate': { en: 'Enter a valid exchange rate', ar: 'أدخل سعر تحويل صحيح' },
  'Enter a valid price': { en: 'Enter a valid price', ar: 'أدخل سعراً صحيحاً' },
  'Enter the gold weight in grams': {
    en: 'Enter the gold weight in grams',
    ar: 'أدخل وزن الذهب بالجرام',
  },
  'Enter the gold price per gram': {
    en: 'Enter the gold price per gram',
    ar: 'أدخل سعر جرام الذهب',
  },
  'Enter the silver weight in grams': {
    en: 'Enter the silver weight in grams',
    ar: 'أدخل وزن الفضة بالجرام',
  },
  'Purity must be between 0 and 1': {
    en: 'Purity must be between 0 and 1',
    ar: 'النقاء لازم يكون بين 0 و1',
  },
  'Enter an amount greater than zero': {
    en: 'Enter an amount greater than zero',
    ar: 'أدخل مبلغاً أكبر من صفر',
  },
  'Enter a description': { en: 'Enter a description', ar: 'أدخل وصفاً' },
  'The due amount cannot exceed the total': {
    en: 'The due amount cannot exceed the total',
    ar: 'المستحق حالياً ما ينفعش يزيد عن الإجمالي',
  },
  'Choose a Zakat cycle': { en: 'Choose a Zakat cycle', ar: 'اختر دورة زكاة' },
  'Enter the gold Nisab in grams': {
    en: 'Enter the gold Nisab in grams',
    ar: 'أدخل نصاب الذهب بالجرام',
  },
  'Enter the silver Nisab in grams': {
    en: 'Enter the silver Nisab in grams',
    ar: 'أدخل نصاب الفضة بالجرام',
  },
};

/**
 * Zod's own default messages ("Too big: expected string to have <=100
 * characters") and any message a schema grows later still reach the user, so
 * they get a short localized sentence instead of English.
 */
const FALLBACK: Record<Language, string> = {
  en: 'Check this field',
  ar: 'راجع هذا الحقل',
};

export function translateValidationMessage(
  message: string | undefined,
  language: Language,
): string | undefined {
  if (!message) return undefined;
  return VALIDATION_MESSAGES[message]?.[language] ?? FALLBACK[language];
}
