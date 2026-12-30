import type { LocalData } from '@/services/local/db';
import type { AppSettings, Product } from '@/types';
import { buildBackup, parseBackup } from '@/utils/backup';
import { buildAllDataCsv } from '@/utils/csv';
import {
  MAX_NOTE_IMAGES,
  noteImageExtension,
  noteImageFileName,
  noteImagesOf,
  referencedNoteImageFiles,
} from '@/utils/noteImages';

const now = new Date('2026-12-01T10:30:00.000Z').getTime();

const preferences: AppSettings = {
  theme: 'dark',
  currency: 'EGP',
  language: 'ar',
  hideAmounts: true,
  liveRates: true,
  appLock: false,
  reminders: false,
  homeShowSavings: true,
  homeShowZakat: false,
  homeShowTrend: true,
  homeShowCategory: false,
  homeShowDues: true,
};

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: 'product-1',
    householdId: 'local-household',
    name: 'Rice',
    normalizedNames: ['rice'],
    categoryId: 'groceries',
    defaultUnit: 'kg',
    createdBy: 'local-user',
    createdAt: now,
    updatedAt: now,
    isActive: true,
    purchaseCount: 0,
    ...overrides,
  };
}

function data(products: Product[]): LocalData {
  return {
    version: 1,
    categories: [],
    shoppingLists: [],
    items: [],
    products,
    purchases: [],
    purchaseIntents: [],
    savings: [],
    dues: [],
    zakat: [],
    activityLogs: [],
  };
}

const noteImages = [
  { id: 'image-1', fileName: 'image-1.jpg', width: 800, height: 600, createdAt: now, createdBy: 'local-user' },
  { id: 'image-2', fileName: 'image-2.png', width: 300, height: 300, createdAt: now, createdBy: 'local-user' },
];

describe('note picture helpers', () => {
  it('names the file after the picker mime type first', () => {
    expect(noteImageExtension('file:///tmp/IMG_0001.HEIC', 'image/jpeg')).toBe('jpg');
    expect(noteImageExtension('file:///tmp/IMG_0001.HEIC')).toBe('heic');
    expect(noteImageExtension('file:///tmp/screenshot.PNG')).toBe('png');
    expect(noteImageExtension('file:///tmp/photo.jpeg')).toBe('jpg');
  });

  it('falls back to jpg for an unknown or missing extension', () => {
    expect(noteImageExtension('file:///tmp/photo')).toBe('jpg');
    expect(noteImageExtension('file:///tmp/photo.tiff')).toBe('jpg');
    expect(noteImageExtension('file:///tmp/photo.jpg?width=200#top')).toBe('jpg');
  });

  it('builds a file name from the row id so a name is never reused', () => {
    expect(noteImageFileName('abc-123', 'jpg')).toBe('abc-123.jpg');
  });

  it('reads pictures off a list item, including one that has none', () => {
    expect(noteImagesOf({ noteImages })).toHaveLength(2);
    expect(noteImagesOf({})).toEqual([]);
    expect(noteImagesOf(null)).toEqual([]);
    // A hand-edited store can hold anything; a bad value must not crash a screen.
    expect(noteImagesOf({ noteImages: 'nope' } as unknown as { noteImages: never })).toEqual([]);
  });

  it('knows which files the stored rows still point at', () => {
    const image = (id: string, fileName: string) => ({
      id,
      fileName,
      width: 1,
      height: 1,
      createdAt: now,
      createdBy: 'local-user',
    });
    const files = referencedNoteImageFiles({
      products: [product({ imageFileName: 'product.jpg' }), product({})],
      items: [
        { noteImages: [image('image-3', 'image-3.jpg')] },
        {},
      ],
      purchases: [{ noteImages: [image('purchase-image', 'purchase-1.jpg')] }],
      purchaseIntents: [{ noteImages: [image('intent-image', 'intent-1.png')] }],
    });

    expect([...files].sort()).toEqual([
      'image-3.jpg',
      'intent-1.png',
      'product.jpg',
      'purchase-1.jpg',
    ]);
    // A file nobody references is garbage the startup sweep may delete.
    expect(files.has('orphan.jpg')).toBe(false);
  });

  it('keeps a note to a handful of pictures', () => {
    expect(MAX_NOTE_IMAGES).toBeGreaterThan(0);
    expect(MAX_NOTE_IMAGES).toBeLessThanOrEqual(20);
  });
});

describe('note pictures in the exports', () => {
  it('carries the product picture and the item pictures through a backup round trip', () => {
    const source = data([product({ imageFileName: 'product.jpg' })]);
    source.items.push({
      id: 'item-1',
      householdId: 'local-household',
      listId: 'list-1',
      productNameSnapshot: 'Rice',
      quantity: 1,
      unit: 'kg',
      categoryId: 'groceries',
      notes: 'The big bag',
      noteImages,
      status: 'pending',
      addedBy: 'local-user',
      addedAt: now,
      updatedAt: now,
      updatedBy: 'local-user',
    });

    const restored = parseBackup(JSON.stringify(buildBackup(source, {
      displayName: 'Ahmed',
      preferences,
    }, now)));

    expect(restored.data.products[0]?.imageFileName).toBe('product.jpg');
    expect(restored.data.items[0]?.noteImages).toHaveLength(2);
    expect(restored.data.items[0]?.noteImages?.[0]?.fileName).toBe('image-1.jpg');
  });

  it('drops a picture row a hand-edited backup left incomplete', () => {
    const source = data([]);
    source.items.push({
      id: 'item-1',
      householdId: 'local-household',
      listId: 'list-1',
      productNameSnapshot: 'Rice',
      quantity: 1,
      unit: 'kg',
      categoryId: 'groceries',
      noteImages,
      status: 'pending',
      addedBy: 'local-user',
      addedAt: now,
      updatedAt: now,
      updatedBy: 'local-user',
    });
    const payload = buildBackup(source, { displayName: 'Ahmed', preferences }, now);
    const broken = {
      ...payload,
      data: {
        ...payload.data,
        items: [{ ...payload.data.items[0]!, noteImages: [{ id: 'image-1' }] }],
      },
    };

    expect(() => parseBackup(JSON.stringify(broken))).toThrow(/not a Family Expenses backup/i);
  });

  it('lists the picture files in the CSV report next to the note text', () => {
    const source = data([product({ notes: 'Cheapest at the corner shop', imageFileName: 'product.jpg' })]);
    source.items.push({
      id: 'item-1',
      householdId: 'local-household',
      listId: 'list-1',
      productNameSnapshot: 'Rice',
      quantity: 1,
      unit: 'kg',
      categoryId: 'groceries',
      noteImages,
      status: 'pending',
      addedBy: 'local-user',
      addedAt: now,
      updatedAt: now,
      updatedBy: 'local-user',
    });
    const csv = buildAllDataCsv(source, 'Ahmed', now);

    expect(csv).toContain('"noteImages"');
    expect(csv).toContain('"image-1.jpg|image-2.png"');
    expect(csv).toContain('"product.jpg"');
    expect(csv).toContain('"Cheapest at the corner shop"');
  });

  it('keeps purchase and unavailable-attempt pictures in backups and CSV', () => {
    const source = data([]);
    const purchaseImage = {
      id: 'purchase-image',
      fileName: 'purchase-1.jpg',
      width: 800,
      height: 600,
      createdAt: now,
      createdBy: 'local-user',
    };
    const intentImage = {
      id: 'intent-image',
      fileName: 'intent-1.png',
      width: 400,
      height: 400,
      createdAt: now,
      createdBy: 'local-user',
    };
    source.purchases.push({
      id: 'purchase-1',
      householdId: 'local-household',
      operationId: 'purchase:purchase-1',
      itemId: 'item-1',
      outcome: 'purchased',
      productId: 'product-1',
      productNameSnapshot: 'Rice',
      quantity: 1,
      unit: 'kg',
      totalPriceMinor: 1250,
      unitPriceMinor: 1250,
      purchasedAt: now,
      purchasedBy: 'local-user',
      shoppingListId: 'list-1',
      categoryId: 'groceries',
      noteImages: [purchaseImage],
    });
    source.purchaseIntents.push({
      id: 'intent-1',
      householdId: 'local-household',
      listId: 'list-1',
      itemId: 'item-2',
      productNameSnapshot: 'Milk',
      outcome: 'unavailable',
      quantity: 0,
      requestedQuantity: 1,
      unit: 'piece',
      totalPriceMinor: 0,
      categoryId: 'groceries',
      noteImages: [intentImage],
      status: 'processed',
      requestedBy: 'local-user',
      createdAt: now,
      processedAt: now,
    });

    const restored = parseBackup(JSON.stringify(buildBackup(source, {
      displayName: 'Ahmed',
      preferences,
    }, now)));
    expect(restored.data.purchases[0]?.noteImages?.[0]?.fileName).toBe('purchase-1.jpg');
    expect(restored.data.purchaseIntents[0]?.noteImages?.[0]?.fileName).toBe('intent-1.png');

    const csv = buildAllDataCsv(source, 'Ahmed', now);
    expect(csv).toContain('"purchase-1.jpg"');
    expect(csv).toContain('"intent-1.png"');
  });
});
