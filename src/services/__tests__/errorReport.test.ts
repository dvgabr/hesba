import { buildErrorReport, kindOf, safeLocation, scrubText } from '@/services/errorReport';
import type { ErrorEntry } from '@/services/errorLog';

const household: ErrorEntry = {
  id: 'e1',
  at: new Date(2026, 11, 15, 10, 20).getTime(),
  message:
    'فشل حفظ الفاتورة لـ أحمد جبر بمبلغ 12,500.00 على الكارت 4111 1111 1111 1111 ورقم 01027952165 وبريد ahmdgabrr@gmail.com',
  context: 'src/features/zakat/forms.ts',
};

const storage: ErrorEntry = {
  id: 'e0',
  at: new Date(2026, 11, 15, 9, 5).getTime(),
  message: 'SQLiteError: UNIQUE constraint failed: expenses.amount (محمد، 3,400.50)',
  context: 'src/db/expenses.ts',
};

const recent: ErrorEntry[] = [household, storage];

describe('scrubText', () => {
  it('keeps the technical skeleton of a storage error', () => {
    expect(scrubText('SQLITE_CONSTRAINT: UNIQUE constraint failed: expenses.amount')).toBe(
      'SQLITE_CONSTRAINT: UNIQUE constraint failed: expenses.amount',
    );
  });

  it('replaces every number, address and quoted value', () => {
    const scrubbed = scrubText(
      'insert into "خالد" failed: 1200.75 for 4111 1111 1111 1111, mail ahmed@example.com, see https://example.com/x',
    );
    expect(scrubbed).not.toMatch(/1200|4111|ahmed|example|خالد/);
    expect(scrubbed).toContain('<number>');
    expect(scrubbed).toContain('<email>');
    expect(scrubbed).toContain('<url>');
  });

  it('drops free words but keeps error vocabulary and dotted names', () => {
    const scrubbed = scrubText('Ahmed could not read zakat_cycles.total, TypeError');
    expect(scrubbed).not.toContain('Ahmed');
    expect(scrubbed).toContain('zakat_cycles.total');
    expect(scrubbed).toContain('TypeError');
  });

  it('collapses a run of Arabic text into one placeholder', () => {
    expect(scrubText('خطأ في حفظ الفاتورة')).toBe('<text>');
  });

  it('reduces a message of nothing but household data to its placeholders', () => {
    expect(scrubText(household.message)).toBe('<text> <number> <email>');
  });
});

describe('safeLocation', () => {
  it('keeps a source path', () => {
    expect(safeLocation('src/features/zakat/forms.ts')).toBe('src/features/zakat/forms.ts');
  });

  it('pulls the component out of a stack line without its line numbers', () => {
    expect(safeLocation('at ZakatForm (bundle.js:1:2345)')).toBe('ZakatForm');
  });

  it('drops free text and bare names', () => {
    expect(safeLocation('الفئة طعام')).toBeUndefined();
    expect(safeLocation('Ahmed')).toBeUndefined();
    expect(safeLocation('ahmed')).toBeUndefined();
  });
});

describe('kindOf', () => {
  it('labels the failure from the recorded text', () => {
    expect(kindOf('SQLiteError: no such table: zakat_cycles')).toBe('storage');
    expect(kindOf('Network request failed')).toBe('network');
    expect(kindOf('Element type is invalid')).toBe('screen');
    expect(kindOf('خطأ')).toBe('unknown');
  });
});

describe('buildErrorReport', () => {
  it('carries no name, amount, card number, phone or email from the log', () => {
    const report = buildErrorReport(household, 'ar', recent);
    for (const secret of ['أحمد', 'جبر', '12,500', '4111', '01027952165', 'ahmdgabrr', 'محمد', '3,400']) {
      expect(report).not.toContain(secret);
    }
  });

  it('keeps the allowlisted facts', () => {
    const report = buildErrorReport(household, 'ar', recent);
    expect(report).toContain('تقرير مشكلة في حِسبة');
    expect(report).toContain('النسخة:');
    expect(report).toContain('الجهاز:');
    expect(report).toContain('الوقت: 2026-12-15 10:20');
    expect(report).toContain('النوع:');
    expect(report).toContain('مكان الحدوث: src/features/zakat/forms.ts');
    expect(report).toContain('الخطأ: <text>');
    expect(report).toContain('آخر أخطاء:');
  });

  it('names the kind of a storage failure in English', () => {
    const report = buildErrorReport(storage, 'en', recent);
    expect(report).toContain('Kind: Storage');
    expect(report).toContain('Where: src/db/expenses.ts');
    expect(report).not.toContain('محمد');
    expect(report).not.toContain('3,400');
  });

  it('stays inside the size the share sheet can carry', () => {
    const long: ErrorEntry = { ...household, message: 'SQLiteError '.repeat(200) };
    expect(buildErrorReport(long, 'en').length).toBeLessThanOrEqual(1200);
  });
});
