import type { LocalData } from '@/services/local/db';
import type { AppSettings, Product } from '@/types';
import { buildBackup, parseBackup } from '@/utils/backup';
import { buildAllDataCsv } from '@/utils/csv';
import {
  MAX_NOTE_IMAGES,
  noteImageExtension,
  noteImageFileName,
  noteImagesOf,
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

  it('reads pictures off a product, including one that has none', () => {
    expect(noteImagesOf(product({ noteImages }))).toHaveLength(2);
    expect(noteImagesOf(product())).toEqual([]);
    expect(noteImagesOf(null)).toEqual([]);
    // A hand-edited store can hold anything; a bad value must not crash a screen.
    expect(noteImagesOf({ noteImages: 'nope' } as unknown as Product)).toEqual([]);
  });

  it('keeps a note to a handful of pictures', () => {
    expect(MAX_NOTE_IMAGES).toBeGreaterThan(0);
    expect(MAX_NOTE_IMAGES).toBeLessThanOrEqual(20);
  });
});

describe('note pictures in the exports', () => {
  it('carries the references through a backup round trip', () => {
    const payload = buildBackup(data([product({ noteImages })]), {
      displayName: 'Ahmed',
      preferences,
    }, now);
    const restored = parseBackup(JSON.stringify(payload));

    expect(restored.data.products[0]?.noteImages).toHaveLength(2);
    expect(restored.data.products[0]?.noteImages?.[0]?.fileName).toBe('image-1.jpg');
  });

  it('drops a picture row a hand-edited backup left incomplete', () => {
    const payload = buildBackup(data([product({ noteImages })]), {
      displayName: 'Ahmed',
      preferences,
    }, now);
    const broken = {
      ...payload,
      data: {
        ...payload.data,
        products: [{ ...payload.data.products[0]!, noteImages: [{ id: 'image-1' }] }],
      },
    };

    expect(() => parseBackup(JSON.stringify(broken))).toThrow(/not a Family Expenses backup/i);
  });

  it('lists the picture files in the CSV report next to the note text', () => {
    const csv = buildAllDataCsv(data([product({ notes: 'Cheapest at the corner shop', noteImages })]), 'Ahmed', now);

    expect(csv).toContain('"noteImages"');
    expect(csv).toContain('"image-1.jpg|image-2.png"');
    expect(csv).toContain('"Cheapest at the corner shop"');
  });
});
