import type { LocalData } from '@/services/local/db';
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

/** One spreadsheet file with a clearly labelled section per local entity. */
export function buildAllDataCsv(data: LocalData, displayName: string, generatedAt = Date.now()): string {
  const lines: string[] = [
    '# Family Expenses local data export',
    cell('generatedAt') + ',' + cell(iso(generatedAt)),
    '',
  ];

  lines.push(...section('profile', ['id', 'displayName', 'householdId'], [
    ['local-user', displayName, 'local-household'],
  ]));

  lines.push(...section('shoppingLists', [
    'id', 'name', 'description', 'shoppingDate', 'status', 'createdBy', 'createdAt', 'updatedAt',
    'itemCount', 'purchasedCount', 'estimatedTotal', 'actualTotal',
  ], data.shoppingLists.map((list) => [
    list.id, list.name, list.description, list.shoppingDate, list.status, list.createdBy,
    iso(list.createdAt), iso(list.updatedAt), list.itemCount, list.purchasedCount,
    money(list.estimatedTotalMinor), money(list.actualTotalMinor),
  ])));

  lines.push(...section('shoppingListItems', [
    'id', 'listId', 'productId', 'productName', 'quantity', 'unit', 'customUnit', 'categoryId',
    'notes', 'status', 'addedBy', 'addedAt', 'updatedAt', 'purchaseId', 'actualQuantity',
    'actualPrice', 'purchasedBy', 'purchasedAt', 'storeName',
  ], data.items.map((item) => [
    item.id, item.listId, item.productId, item.productNameSnapshot, item.quantity, item.unit,
    item.customUnit, item.categoryId, item.notes, item.status, item.addedBy, iso(item.addedAt),
    iso(item.updatedAt), item.purchaseId, item.actualQuantity, money(item.actualPriceMinor),
    item.purchasedBy, iso(item.purchasedAt), item.storeName,
  ])));

  lines.push(...section('products', [
    'id', 'name', 'normalizedNames', 'categoryId', 'defaultUnit', 'customUnit',
    'lastKnownPrice', 'lastPurchasedAt', 'createdBy', 'createdAt', 'updatedAt', 'isActive', 'purchaseCount',
  ], data.products.map((product) => [
    product.id, product.name, product.normalizedNames.join('|'),
    product.categoryId, product.defaultUnit, product.customUnit, money(product.lastKnownPriceMinor),
    iso(product.lastPurchasedAt), product.createdBy, iso(product.createdAt), iso(product.updatedAt),
    product.isActive, product.purchaseCount,
  ])));

  lines.push(...section('purchases', [
    'id', 'operationId', 'itemId', 'productId', 'productName', 'outcome', 'quantity', 'unit',
    'customUnit', 'totalPrice', 'unitPrice', 'purchasedAt', 'purchasedBy', 'shoppingListId',
    'categoryId', 'storeName', 'notes', 'correctionOf',
  ], data.purchases.map((purchase) => [
    purchase.id, purchase.operationId, purchase.itemId, purchase.productId,
    purchase.productNameSnapshot, purchase.outcome, purchase.quantity, purchase.unit,
    purchase.customUnit, money(purchase.totalPriceMinor), money(purchase.unitPriceMinor),
    iso(purchase.purchasedAt), purchase.purchasedBy, purchase.shoppingListId,
    purchase.categoryId, purchase.storeName, purchase.notes, purchase.correctionOf,
  ])));

  lines.push(...section('purchaseIntents', [
    'id', 'itemId', 'listId', 'productId', 'productName', 'outcome', 'quantity', 'requestedQuantity',
    'unit', 'totalPrice', 'categoryId', 'status', 'requestedBy', 'createdAt', 'processedAt',
    'purchaseId',
  ], data.purchaseIntents.map((intent) => [
    intent.id, intent.itemId, intent.listId, intent.productId, intent.productNameSnapshot,
    intent.outcome, intent.quantity, intent.requestedQuantity, intent.unit,
    money(intent.totalPriceMinor), intent.categoryId, intent.status, intent.requestedBy,
    iso(intent.createdAt), iso(intent.processedAt), intent.purchaseId,
  ])));

  lines.push(...section('savings', [
    'id', 'kind', 'name', 'currency', 'value', 'grams', 'karat', 'pricePerGram', 'place',
    'notes', 'createdBy', 'createdAt', 'updatedAt',
  ], data.savings.map((asset) => [
    asset.id, asset.kind, asset.name, asset.currency, money(asset.amountMinor), asset.grams,
    asset.karat, money(asset.pricePerGramMinor), asset.place, asset.notes, asset.createdBy,
    iso(asset.createdAt), iso(asset.updatedAt),
  ])));

  lines.push(...section('dues', [
    'id', 'type', 'person', 'amount', 'description', 'dueDate', 'category', 'notes',
    'paid', 'remaining', 'status', 'overdue', 'createdBy', 'createdAt', 'updatedAt',
  ], data.dues.map((due) => {
    const summary = dueSummary(due);
    return [
      due.id, due.type, due.person, money(due.amountMinor), due.description, due.dueDate,
      due.category, due.notes, money(summary.paidMinor), money(summary.remainingMinor),
      summary.status, summary.isOverdue, due.createdBy, iso(due.createdAt), iso(due.updatedAt),
    ];
  })));

  lines.push(...section('duePayments', [
    'id', 'dueId', 'person', 'type', 'amount', 'paidAt', 'note', 'createdAt',
  ], data.dues.flatMap((due) => due.payments.map((payment) => [
    payment.id, due.id, due.person, due.type, money(payment.amountMinor),
    iso(payment.paidAt), payment.note, iso(payment.createdAt),
  ]))));

  lines.push(...section('categories', [
    'id', 'name', 'icon', 'color', 'isActive', 'isDefault', 'createdAt', 'updatedAt',
  ], data.categories.map((category) => [
    category.id, category.name, category.icon, category.color,
    category.isActive, category.isDefault, iso(category.createdAt), iso(category.updatedAt),
  ])));

  lines.push(...section('activityLog', [
    'id', 'action', 'entityType', 'entityId', 'performedBy', 'createdAt', 'metadata',
  ], data.activityLogs.map((entry) => [
    entry.id, entry.action, entry.entityType, entry.entityId, entry.performedBy,
    iso(entry.createdAt), JSON.stringify(entry.metadata),
  ])));

  return `\ufeff${lines.join('\r\n')}`;
}
