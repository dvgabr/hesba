/**
 * Free-text purchase parser for the Quick add screen.
 *
 * It accepts one or more items in English or Arabic, with Arabic-Indic digits,
 * and extracts the product name, quantity, unit, item note, price and an
 * explicit category. Examples:
 *
 *   2 kg tomato for 50
 *   I bought 2kg tomoto by 50
 *   ٢ كيلو طماطم ب ٥٠ ج
 *   Milk 2 L for 30
 *   3 bottles of water 15
 *   اشتريت ٢ كيلو طماطم ب ٥٠ من الخضار
 *   معطر ملابس (بريحة النظافة) ب ١٠٠ جنيه من المنظفات
 *   اشتريت شامبو للشعر ب ٢٠٠ و ٢ كيلو بطاطس
 *
 * The parser is deliberately forgiving and never touches the database; the
 * preview screen lets the user verify (and edit) the result before anything is
 * written. Multi-item parsing is an orchestration layer: the same single-item
 * routine parses every detected segment, so there is only one parsing engine.
 */


/**
 * The parser lives in `./quick-add`: vocabulary and regular expressions, text
 * normalization, segmentation, word classification, category resolution,
 * signals, the parsing engine and the draft rewriting helpers. This module is
 * the stable public surface every screen and test imports.
 */
export type {
  QuickAddErrorReason,
  QuickAddWarningCode,
  ParsedQuickAddCategory,
  ParsedQuickAddEntry,
  QuickAddParseError,
  QuickAddParseResult,
  MultiItemParseResult,
} from './quick-add/types';

export { parseQuickAdd, parseMultipleQuickAddItems, type QuickAddParseOptions } from './quick-add/parse';
export {
  serializeQuickAddEntry,
  replaceQuickAddEntry,
  removeQuickAddEntry,
  type QuickAddDraft,
} from './quick-add/rewrite';
