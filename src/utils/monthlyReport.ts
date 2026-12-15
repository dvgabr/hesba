import { formatMoney } from './money';
import type { CurrencyCode } from '@/types';

/**
 * The monthly expense report as a printable page.
 *
 * It is built here, apart from the printing, so the layout can be tested
 * without a device: the same input always produces the same HTML. Numbers are
 * formatted with the app's own money formatter, so the PDF and the screen never
 * disagree about a total.
 */
export interface MonthlyReportInput {
  /** Month heading, already localised, such as "December 2026". */
  monthLabel: string;
  appName: string;
  currency: CurrencyCode;
  totalMinor: number;
  previousTotalMinor: number;
  changePercent: number | null;
  purchaseCount: number;
  categories: { label: string; valueMinor: number }[];
  products: { name: string; quantity: number; totalMinor: number }[];
  purchases: { date: string; product: string; quantity: number; totalMinor: number }[];
  generatedAt: number;
  language: 'en' | 'ar';
}

const COPY = {
  en: {
    report: 'Monthly expenses',
    total: 'Total spent',
    previous: 'Previous month',
    change: 'Change',
    count: 'Purchases',
    byCategory: 'By category',
    topProducts: 'Top products',
    purchases: 'Purchases',
    empty: 'No purchases recorded this month.',
    generated: 'Generated',
    date: 'Date',
    product: 'Product',
    quantity: 'Quantity',
    amount: 'Amount',
    noChange: 'No previous month to compare',
  },
  ar: {
    report: 'تقرير المصاريف الشهرية',
    total: 'إجمالي المصروف',
    previous: 'الشهر السابق',
    change: 'التغيير',
    count: 'عدد المشتريات',
    byCategory: 'حسب الفئة',
    topProducts: 'أعلى المنتجات',
    purchases: 'المشتريات',
    empty: 'مفيش مشتريات مسجلة الشهر ده.',
    generated: 'اتعمل في',
    date: 'التاريخ',
    product: 'المنتج',
    quantity: 'الكمية',
    amount: 'المبلغ',
    noChange: 'مفيش شهر سابق للمقارنة',
  },
} as const;

/** Escapes text that came from a product or category name. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function percent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(0)}%`;
}

export function buildMonthlyReportHtml(input: MonthlyReportInput): string {
  const copy = COPY[input.language];
  const money = (minor: number) => formatMoney(minor, input.currency);
  const rtl = input.language === 'ar';
  const generated = new Date(input.generatedAt);
  const generatedLabel = `${generated.getFullYear()}-${String(generated.getMonth() + 1).padStart(2, '0')}-${String(
    generated.getDate(),
  ).padStart(2, '0')}`;

  const rows = (items: readonly string[]) => items.join('');
  const categories = input.categories.length
    ? rows(
        input.categories.map(
          (entry) =>
            `<tr><td>${escapeHtml(entry.label)}</td><td class="num">${money(entry.valueMinor)}</td></tr>`,
        ),
      )
    : '';

  const products = input.products.length
    ? rows(
        input.products.map(
          (entry) =>
            `<tr><td>${escapeHtml(entry.name)}</td><td class="num">${entry.quantity}</td><td class="num">${money(
              entry.totalMinor,
            )}</td></tr>`,
        ),
      )
    : '';

  const purchases = input.purchases.length
    ? rows(
        input.purchases.map(
          (entry) =>
            `<tr><td>${escapeHtml(entry.date)}</td><td>${escapeHtml(entry.product)}</td><td class="num">${
              entry.quantity
            }</td><td class="num">${money(entry.totalMinor)}</td></tr>`,
        ),
      )
    : `<tr><td colspan="4" class="empty">${copy.empty}</td></tr>`;

  const change = input.changePercent === null ? copy.noChange : percent(input.changePercent);

  return `<!DOCTYPE html>
<html lang="${input.language}" dir="${rtl ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8" />
<title>${copy.report} — ${escapeHtml(input.monthLabel)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, "Segoe UI", Roboto, "Noto Naskh Arabic", sans-serif; color: #251f21; margin: 32px; }
  h1 { font-size: 24px; margin: 0 0 4px; }
  h2 { font-size: 15px; margin: 28px 0 8px; color: #585254; text-transform: uppercase; letter-spacing: .04em; }
  .sub { color: #585254; font-size: 13px; margin: 0; }
  .totals { display: flex; gap: 12px; margin-top: 20px; }
  .card { flex: 1; border: 1px solid #eae9ea; border-radius: 12px; padding: 12px 14px; }
  .card .label { font-size: 11px; color: #585254; text-transform: uppercase; letter-spacing: .04em; }
  .card .value { font-size: 20px; font-weight: 600; margin-top: 4px; }
  .card .value.accent { color: #73a89a; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: start; padding: 8px 6px; border-bottom: 1px solid #eae9ea; }
  th { font-size: 11px; color: #585254; text-transform: uppercase; letter-spacing: .04em; }
  td.num, th.num { text-align: end; font-variant-numeric: tabular-nums; }
  td.empty { color: #585254; text-align: center; padding: 20px; }
  footer { margin-top: 28px; color: #585254; font-size: 11px; }
</style>
</head>
<body>
  <h1>${copy.report}</h1>
  <p class="sub">${escapeHtml(input.appName)} — ${escapeHtml(input.monthLabel)}</p>

  <div class="totals">
    <div class="card"><div class="label">${copy.total}</div><div class="value accent">${money(
      input.totalMinor,
    )}</div></div>
    <div class="card"><div class="label">${copy.previous}</div><div class="value">${money(
      input.previousTotalMinor,
    )}</div></div>
    <div class="card"><div class="label">${copy.change}</div><div class="value">${escapeHtml(
      change,
    )}</div></div>
    <div class="card"><div class="label">${copy.count}</div><div class="value">${
      input.purchaseCount
    }</div></div>
  </div>

  ${
    categories
      ? `<h2>${copy.byCategory}</h2><table><thead><tr><th>${copy.byCategory}</th><th class="num">${copy.amount}</th></tr></thead><tbody>${categories}</tbody></table>`
      : ''
  }

  ${
    products
      ? `<h2>${copy.topProducts}</h2><table><thead><tr><th>${copy.product}</th><th class="num">${copy.quantity}</th><th class="num">${copy.amount}</th></tr></thead><tbody>${products}</tbody></table>`
      : ''
  }

  <h2>${copy.purchases}</h2>
  <table>
    <thead><tr><th>${copy.date}</th><th>${copy.product}</th><th class="num">${copy.quantity}</th><th class="num">${copy.amount}</th></tr></thead>
    <tbody>${purchases}</tbody>
  </table>

  <footer>${copy.generated} ${generatedLabel}</footer>
</body>
</html>`;
}
