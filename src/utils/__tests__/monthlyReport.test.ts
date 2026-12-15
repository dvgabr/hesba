import { buildMonthlyReportHtml, escapeHtml, type MonthlyReportInput } from '@/utils/monthlyReport';

const base: MonthlyReportInput = {
  monthLabel: 'December 2026',
  appName: 'Hesba',
  currency: 'EGP',
  totalMinor: 123450,
  previousTotalMinor: 100000,
  changePercent: 23,
  purchaseCount: 2,
  categories: [{ label: 'Groceries', valueMinor: 100000 }],
  products: [{ name: 'Rice', quantity: 1, totalMinor: 100000 }],
  purchases: [
    { date: '2026-12-03', product: 'Rice', quantity: 2, totalMinor: 100000 },
    { date: '2026-12-05', product: 'Milk', quantity: 1, totalMinor: 23450 },
  ],
  generatedAt: new Date(2026, 11, 15).getTime(),
  language: 'en',
};

describe('monthly report HTML', () => {
  it('writes the month, the totals and every purchase', () => {
    const html = buildMonthlyReportHtml(base);

    expect(html).toContain('December 2026');
    expect(html).toContain('1,234.50');
    expect(html).toContain('Rice');
    expect(html).toContain('Milk');
    expect(html).toContain('+23%');
    expect(html).toContain('dir="ltr"');
  });

  it('lays the page out right to left for Arabic', () => {
    const html = buildMonthlyReportHtml({ ...base, language: 'ar' });

    expect(html).toContain('dir="rtl"');
    expect(html).toContain('تقرير المصاريف الشهرية');
  });

  it('escapes a product name instead of letting it break the table', () => {
    const html = buildMonthlyReportHtml({
      ...base,
      purchases: [{ date: '2026-12-03', product: '<script>x</script>', quantity: 1, totalMinor: 100 }],
    });

    expect(html).not.toContain('<script>x</script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('says so when the month has no purchases', () => {
    const html = buildMonthlyReportHtml({ ...base, purchases: [], purchaseCount: 0 });

    expect(html).toContain('No purchases recorded this month.');
  });

  it('escapes the characters that matter', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });
});
