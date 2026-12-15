import type { QuantityUnit } from '@/types';

export type QuickAddErrorReason = 'name' | 'quantity' | 'price';

export type QuickAddWarningCode =
  | 'ambiguousConjunction'
  | 'unmatchedParenthesis'
  | 'unparsedNumbers'
  | 'missingProduct';

export interface ParsedQuickAddCategory {
  id?: string;
  name: string;
  /** Set by the preview resolver: the category does not exist yet. */
  isNew?: boolean;
}

export interface ParsedQuickAddEntry {
  raw: string;
  name: string;
  /** Variant or extra detail typed in parentheses, e.g. "للشعر الجاف". */
  note?: string;
  quantity: number;
  unit: QuantityUnit;
  /** False when the unit was defaulted because the user only typed a name. */
  unitExplicit: boolean;
  /** Total paid for the line. Missing when the user is only planning. */
  totalPriceMinor?: number;
  /** Best-known category id (explicit mention or inferred from the name). */
  categoryId: string;
  /** The category explicitly typed by the user, when any. */
  category?: ParsedQuickAddCategory;
  confidence: number;
  requiresConfirmation: boolean;
  warnings?: QuickAddWarningCode[];
}

export interface QuickAddParseError {
  raw: string;
  reason: QuickAddErrorReason;
}

export interface QuickAddParseResult {
  entries: ParsedQuickAddEntry[];
  errors: QuickAddParseError[];
}

export interface MultiItemParseResult {
  items: ParsedQuickAddEntry[];
  errors: QuickAddParseError[];
  confidence: number;
  requiresConfirmation: boolean;
  warnings: QuickAddWarningCode[];
  originalText: string;
}
