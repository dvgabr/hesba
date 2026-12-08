import type { LocalData } from '@/services/local/db';
import type { AppSettings } from '@/types';
import { dueSummary } from './dues';
import { fromMinor } from './money';

type CsvValue = string | number | boolean | null | undefined;

function cell(value: CsvValue): string {
  if (value === null || value === undefined) return '';
  return `"${String(value).replaceAll('"', '""')}"`;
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

function iso(timestamp: number | undefined): string {
  return timestamp ? new Date(timestamp).toISOString() : '';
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
    cell('generatedAt') + ',' + cell(iso(generatedAt)),
    '',
  ];

  lines.push(...section('profile', ['id', 'displayName', 'householdId'], [
    ['local-user', displayName, 'local-household'],
  ]));

  if (preferences) {
    lines.push(...section('preferences', ['theme', 'currency', 'language', 'hideAmounts'], [
      [preferences.theme, preferences.currency, preferences.language, preferences.hideAmounts],
    ]));
  }

  lines.push(...section('shoppingLists', [
    'id', 'householdId', 'name', 'description', 'shoppingDate', 'status', 'createdBy', 'createdAt',
    'updatedAt', 'updatedBy', 'completedAt', 'itemCount', 'purchasedCount', 'estimatedTotal',
    'actualTotal',
  ], data.shoppingLists.map((list) => [
    list.id, list.householdId, list.name, list.description, list.shoppingDate, list.status,
    list.createdBy, iso(list.createdAt), iso(list.updatedAt), list.updatedBy,
    iso(list.completedAt), list.itemCount, list.purchasedCount, money(list.estimatedTotalMinor),
    money(list.actualTotalMinor),
  ])));

  lines.push(...section('shoppingListItems', [
    'id', 'householdId', 'listId', 'productId', 'productName', 'quantity', 'unit', 'customUnit',
    'categoryId', 'notes', 'status', 'addedBy', 'addedAt', 'updatedAt', 'updatedBy', 'purchaseId',
    'actualQuantity', 'actualPrice', 'actualUnitPrice', 'purchasedBy', 'purchasedAt', 'storeName',
  ], data.items.map((item) => [
    item.id, item.householdId, item.listId, item.productId, item.productNameSnapshot,
    item.quantity, item.unit, item.customUnit, item.categoryId, item.notes, item.status,
    item.addedBy, iso(item.addedAt), iso(item.updatedAt), item.updatedBy, item.purchaseId,
    item.actualQuantity, money(item.actualPriceMinor), money(item.actualUnitPriceMinor),
    item.purchasedBy, iso(item.purchasedAt), item.storeName,
  ])));

  lines.push(...section('products', [
    'id', 'householdId', 'name', 'nameEn', 'nameAr', 'normalizedNames', 'categoryId',
    'defaultUnit', 'customUnit', 'imageUrl', 'lastKnownPrice', 'lastPurchasedAt', 'createdBy',
    'createdAt', 'updatedAt', 'isActive', 'purchaseCount', 'isFavorite',
  ], data.products.map((product) => [
    product.id, product.householdId, product.name, product.nameEn, product.nameAr,
    product.normalizedNames.join('|'), product.categoryId, product.defaultUnit,
    product.customUnit, product.imageUrl, money(product.lastKnownPriceMinor),
    iso(product.lastPurchasedAt), product.createdBy, iso(product.createdAt),
    iso(product.updatedAt), product.isActive, product.purchaseCount, product.isFavorite,
  ])));

  lines.push(...section('purchases', [
    'id', 'householdId', 'operationId', 'itemId', 'productId', 'productName', 'outcome',
    'quantity', 'unit', 'customUnit', 'totalPrice', 'unitPrice', 'purchasedAt', 'purchasedBy',
    'shoppingListId', 'categoryId', 'storeName', 'notes', 'correctionOf',
    'previousTotalPrice', 'previousUnitPrice', 'correctedAt',
  ], data.purchases.map((purchase) => [
    purchase.id, purchase.householdId, purchase.operationId, purchase.itemId, purchase.productId,
    purchase.productNameSnapshot, purchase.outcome, purchase.quantity, purchase.unit,
    purchase.customUnit, money(purchase.totalPriceMinor), money(purchase.unitPriceMinor),
    iso(purchase.purchasedAt), purchase.purchasedBy, purchase.shoppingListId,
    purchase.categoryId, purchase.storeName, purchase.notes, purchase.correctionOf,
    money(purchase.previousTotalPriceMinor), money(purchase.previousUnitPriceMinor),
    iso(purchase.correctedAt),
  ])));

  lines.push(...section('purchaseIntents', [
    'id', 'householdId', 'itemId', 'listId', 'productId', 'productName', 'outcome', 'quantity',
    'requestedQuantity', 'unit', 'customUnit', 'totalPrice', 'categoryId', 'storeName', 'notes',
    'status', 'requestedBy', 'createdAt', 'processedAt', 'purchaseId', 'error',
  ], data.purchaseIntents.map((intent) => [
    intent.id, intent.householdId, intent.itemId, intent.listId, intent.productId,
    intent.productNameSnapshot, intent.outcome, intent.quantity, intent.requestedQuantity,
    intent.unit, intent.customUnit, money(intent.totalPriceMinor), intent.categoryId,
    intent.storeName, intent.notes, intent.status, intent.requestedBy, iso(intent.createdAt),
    iso(intent.processedAt), intent.purchaseId, intent.error,
  ])));

  lines.push(...section('savings', [
    'id', 'householdId', 'kind', 'name', 'currency', 'value', 'grams', 'karat', 'pricePerGram',
    'originalBaseValue', 'originalBaseCurrency', 'place', 'notes', 'createdBy', 'createdAt',
    'updatedAt',
  ], data.savings.map((asset) => [
    asset.id, asset.householdId, asset.kind, asset.name, asset.currency,
    money(asset.amountMinor), asset.grams, asset.karat, money(asset.pricePerGramMinor),
    money(asset.originalBaseValueMinor), asset.originalBaseCurrency, asset.place, asset.notes,
    asset.createdBy, iso(asset.createdAt), iso(asset.updatedAt),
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
      due.updatedBy, iso(due.createdAt), iso(due.updatedAt),
    ];
  })));

  lines.push(...section('duePayments', [
    'id', 'dueId', 'person', 'type', 'amount', 'paidAt', 'note', 'createdAt',
  ], data.dues.flatMap((due) => due.payments.map((payment) => [
    payment.id, due.id, due.person, due.type, money(payment.amountMinor),
    iso(payment.paidAt), payment.note, iso(payment.createdAt),
  ]))));

  lines.push(...section('categories', [
    'id', 'householdId', 'name', 'nameEn', 'nameAr', 'icon', 'color', 'isActive', 'isDefault',
    'createdAt', 'updatedAt',
  ], data.categories.map((category) => [
    category.id, category.householdId, category.name, category.nameEn, category.nameAr,
    category.icon, category.color, category.isActive, category.isDefault,
    iso(category.createdAt), iso(category.updatedAt),
  ])));

  lines.push(...section('activityLog', [
    'id', 'householdId', 'action', 'entityType', 'entityId', 'performedBy', 'createdAt',
    'metadata',
  ], data.activityLogs.map((entry) => [
    entry.id, entry.householdId, entry.action, entry.entityType, entry.entityId,
    entry.performedBy, iso(entry.createdAt), JSON.stringify(entry.metadata),
  ])));

  return `\ufeff${lines.join('\r\n')}`;
}
