import type { LocalData } from '@/services/local/db';
import type { AppSettings } from '@/types';
import { dueSummary } from './dues';
import { fromMinor } from './money';
import { noteImagesOf } from './noteImages';

type CsvValue = string | number | boolean | null | undefined;

function cell(value: CsvValue): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  // A product called "=SUM(A1)" is a formula to a spreadsheet, not a name.
  const guarded = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${guarded.replaceAll('"', '""')}"`;
}

function section(title: string, headers: readonly string[], rows: readonly (readonly CsvValue[])[]): string[] {
  return [
    `# ${title}`,
    headers.map(cell).join(','),
    ...rows.map((row) => row.map(cell).join(',')),
    '',
  ];
}

function money(minor: number | undefined): string | undefined {
  return minor === undefined ? undefined : fromMinor(minor).toFixed(2);
}

/**
 * Local wall-clock time with its offset. The export used to write UTC while the
 * screens grouped by local month, so a 00:30 Cairo purchase landed in the
 * previous month in the spreadsheet.
 */
function localStamp(timestamp: number | undefined): string {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const pad = (value: number) => String(value).padStart(2, '0');
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const absolute = Math.abs(offset);
  return [
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    `${pad(date.getHours())}:${pad(date.getMinutes())}`,
    `${sign}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`,
  ].join(' ');
}

/**
 * One spreadsheet file with a clearly labelled section per local entity.
 *
 * Every field of every record is exported (including household ids, audit
 * fields and correction history) so this file is a complete, human-readable
 * report. Use the JSON backup to restore a device; this CSV is for accounting.
 */
export function buildAllDataCsv(
  data: LocalData,
  displayName: string,
  generatedAt = Date.now(),
  preferences?: AppSettings,
): string {
  const lines: string[] = [
    '# Family Expenses local data export',
    cell('generatedAt') + ',' + cell(localStamp(generatedAt)),
    '',
  ];

  lines.push(...section('profile', ['id', 'displayName', 'householdId'], [
    ['local-user', displayName, 'local-household'],
  ]));

  if (preferences) {
    lines.push(...section('preferences', ['theme', 'currency', 'language', 'hideAmounts', 'liveRates'], [
      [
        preferences.theme,
        preferences.currency,
        preferences.language,
        preferences.hideAmounts,
        preferences.liveRates,
      ],
    ]));
  }

  lines.push(...section('shoppingLists', [
    'id', 'householdId', 'name', 'description', 'shoppingDate', 'status', 'createdBy', 'createdAt',
    'updatedAt', 'updatedBy', 'completedAt', 'itemCount', 'purchasedCount', 'estimatedTotal',
    'actualTotal',
  ], data.shoppingLists.map((list) => [
    list.id, list.householdId, list.name, list.description, list.shoppingDate, list.status,
    list.createdBy, localStamp(list.createdAt), localStamp(list.updatedAt), list.updatedBy,
    localStamp(list.completedAt), list.itemCount, list.purchasedCount, money(list.estimatedTotalMinor),
    money(list.actualTotalMinor),
  ])));

  lines.push(...section('shoppingListItems', [
    'id', 'householdId', 'listId', 'productId', 'productName', 'quantity', 'unit', 'customUnit',
    'categoryId', 'notes', 'noteImages', 'status', 'addedBy', 'addedAt', 'updatedAt', 'updatedBy',
    'purchaseId', 'actualQuantity', 'actualPrice', 'actualUnitPrice', 'purchasedBy', 'purchasedAt',
    'storeName',
  ], data.items.map((item) => [
    item.id, item.householdId, item.listId, item.productId, item.productNameSnapshot,
    item.quantity, item.unit, item.customUnit, item.categoryId, item.notes,
    noteImagesOf(item).map((image) => image.fileName).join('|'), item.status,
    item.addedBy, localStamp(item.addedAt), localStamp(item.updatedAt), item.updatedBy, item.purchaseId,
    item.actualQuantity, money(item.actualPriceMinor), money(item.actualUnitPriceMinor),
    item.purchasedBy, localStamp(item.purchasedAt), item.storeName,
  ])));

  lines.push(...section('products', [
    'id', 'householdId', 'name', 'nameEn', 'nameAr', 'normalizedNames', 'synonyms', 'categoryId',
    'defaultUnit', 'customUnit', 'imageUrl', 'lastKnownPrice', 'lastPurchasedAt', 'createdBy',
    'createdAt', 'updatedAt', 'isActive', 'purchaseCount', 'isFavorite', 'notes', 'imageFileName',
  ], data.products.map((product) => [
    product.id, product.householdId, product.name, product.nameEn, product.nameAr,
    product.normalizedNames.join('|'), (product.synonyms ?? []).join('|'), product.categoryId,
    product.defaultUnit, product.customUnit, product.imageUrl, money(product.lastKnownPriceMinor),
    localStamp(product.lastPurchasedAt), product.createdBy, localStamp(product.createdAt),
    localStamp(product.updatedAt), product.isActive, product.purchaseCount, product.isFavorite,
    product.notes, product.imageFileName,
  ])));

  lines.push(...section('purchases', [
    'id', 'householdId', 'operationId', 'itemId', 'productId', 'productName', 'outcome',
    'quantity', 'unit', 'customUnit', 'totalPrice', 'unitPrice', 'purchasedAt', 'purchasedBy',
    'shoppingListId', 'categoryId', 'storeName', 'notes', 'noteImages', 'correctionOf',
    'previousTotalPrice', 'previousUnitPrice', 'correctedAt',
  ], data.purchases.map((purchase) => [
    purchase.id, purchase.householdId, purchase.operationId, purchase.itemId, purchase.productId,
    purchase.productNameSnapshot, purchase.outcome, purchase.quantity, purchase.unit,
    purchase.customUnit, money(purchase.totalPriceMinor), money(purchase.unitPriceMinor),
    localStamp(purchase.purchasedAt), purchase.purchasedBy, purchase.shoppingListId,
    purchase.categoryId, purchase.storeName, purchase.notes,
    noteImagesOf(purchase).map((image) => image.fileName).join('|'), purchase.correctionOf,
    money(purchase.previousTotalPriceMinor), money(purchase.previousUnitPriceMinor),
    localStamp(purchase.correctedAt),
  ])));

  lines.push(...section('purchaseIntents', [
    'id', 'householdId', 'itemId', 'listId', 'productId', 'productName', 'outcome', 'quantity',
    'requestedQuantity', 'unit', 'customUnit', 'totalPrice', 'categoryId', 'storeName', 'notes',
    'noteImages', 'status', 'requestedBy', 'createdAt', 'processedAt', 'purchaseId', 'error',
  ], data.purchaseIntents.map((intent) => [
    intent.id, intent.householdId, intent.itemId, intent.listId, intent.productId,
    intent.productNameSnapshot, intent.outcome, intent.quantity, intent.requestedQuantity,
    intent.unit, intent.customUnit, money(intent.totalPriceMinor), intent.categoryId,
    intent.storeName, intent.notes, noteImagesOf(intent).map((image) => image.fileName).join('|'),
    intent.status, intent.requestedBy, localStamp(intent.createdAt),
    localStamp(intent.processedAt), intent.purchaseId, intent.error,
  ])));

  lines.push(...section('savings', [
    'id', 'householdId', 'kind', 'name', 'currency', 'value', 'grams', 'karat', 'pricePerGram',
    'originalBaseValue', 'originalBaseCurrency', 'place', 'notes', 'createdBy', 'createdAt',
    'updatedAt',
  ], data.savings.map((asset) => [
    asset.id, asset.householdId, asset.kind, asset.name, asset.currency,
    money(asset.amountMinor), asset.grams, asset.karat, money(asset.pricePerGramMinor),
    money(asset.originalBaseValueMinor), asset.originalBaseCurrency, asset.place, asset.notes,
    asset.createdBy, localStamp(asset.createdAt), localStamp(asset.updatedAt),
  ])));

  lines.push(...section('dues', [
    'id', 'householdId', 'type', 'person', 'amount', 'description', 'dueDate', 'category',
    'notes', 'paid', 'remaining', 'status', 'overdue', 'createdBy', 'updatedBy', 'createdAt',
    'updatedAt',
  ], data.dues.map((due) => {
    const summary = dueSummary(due);
    return [
      due.id, due.householdId, due.type, due.person, money(due.amountMinor), due.description,
      due.dueDate, due.category, due.notes, money(summary.paidMinor),
      money(summary.remainingMinor), summary.status, summary.isOverdue, due.createdBy,
      due.updatedBy, localStamp(due.createdAt), localStamp(due.updatedAt),
    ];
  })));

  lines.push(...section('duePayments', [
    'id', 'dueId', 'person', 'type', 'amount', 'paidAt', 'note', 'createdAt',
  ], data.dues.flatMap((due) => due.payments.map((payment) => [
    payment.id, due.id, due.person, due.type, money(payment.amountMinor),
    localStamp(payment.paidAt), payment.note, localStamp(payment.createdAt),
  ]))));

  lines.push(...section('categories', [
    'id', 'householdId', 'name', 'nameEn', 'nameAr', 'icon', 'color', 'isActive', 'isDefault',
    'createdAt', 'updatedAt',
  ], data.categories.map((category) => [
    category.id, category.householdId, category.name, category.nameEn, category.nameAr,
    category.icon, category.color, category.isActive, category.isDefault,
    localStamp(category.createdAt), localStamp(category.updatedAt),
  ])));

  lines.push(...section('activityLog', [
    'id', 'householdId', 'action', 'entityType', 'entityId', 'performedBy', 'createdAt',
    'metadata',
  ], data.activityLogs.map((entry) => [
    entry.id, entry.householdId, entry.action, entry.entityType, entry.entityId,
    entry.performedBy, localStamp(entry.createdAt), JSON.stringify(entry.metadata),
  ])));

  return `\ufeff${lines.join('\r\n')}`;
}
