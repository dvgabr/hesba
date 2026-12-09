import { DOMParser, type Element } from '@xmldom/xmldom';

/**
 * iSagha market prices.
 *
 * The public price page is server-rendered HTML and React Native has no
 * `DOMParser`, so `@xmldom/xmldom` supplies one. The page as a whole is not
 * valid XML (unclosed void elements, Alpine `x-bind:` attributes), so only the
 * `<tbody>` that holds the price rows is parsed, after those HTML-only
 * attributes are removed. Every step fails soft: a markup change makes the
 * panel show "market unavailable" instead of wrong numbers.
 */

/** Refresh window: the page updates continuously, but 10 minutes is plenty. */
export const ISAGHA_TTL_MS = 10 * 60 * 1000;

export type IsaghaPriceType = 'gram' | 'coin' | 'ounce';
export type IsaghaGapDirection = 'positive' | 'negative';

export interface IsaghaPrice {
  /** Source row key: a karat ("21"), "pound" or "ounce". */
  unit: string;
  /** Row label as published (Arabic). */
  name: string;
  type: IsaghaPriceType;
  karat: number | null;
  currency: 'EGP' | 'USD';
  /** Price the dealer sells to you at. */
  sell: number | null;
  /** Difference between the local and the global price, sell side. */
  sellGap: number | null;
  sellGapDirection: IsaghaGapDirection | null;
  /** Price the dealer buys from you at. */
  buy: number | null;
  buyGap: number | null;
  buyGapDirection: IsaghaGapDirection | null;
  change: number | null;
  changePercent: number | null;
}

export interface IsaghaSnapshot {
  source: 'iSagha';
  /** Epoch milliseconds when the snapshot was fetched. */
  fetchedAt: number;
  rows: IsaghaPrice[];
}

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const BIDI_MARKS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

/** The price rows live in a table body; the header is not needed. */
const TBODY_PATTERN = /<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i;
/**
 * Alpine/Livewire directives (`x-bind:hidden`, `wire:key`, `@click`, `:class`)
 * use prefixes that are not declared namespaces, which XML parsing rejects.
 */
const DIRECTIVE_ATTRS = /\s(?:x-bind|x-on|x-data|x-init|x-show|wire|livewire|v-|@|:)[^\s=<>]*="[^"]*"/gi;
/** HTML named entities that XML does not predefine. */
const NAMED_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

function decodeEntities(text: string): string {
  return text.replace(/&([a-z]+);/gi, (entity, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? entity);
}

/**
 * Turns "‎-0.08%" or "١٢٣٫٥ ج.م" into a number. Percent signs, currency
 * suffixes, arrows and thousands separators are dropped; null means "no value".
 */
export function parseMarketNumber(value: string | null | undefined): number | null {
  if (!value) return null;
  const ascii = value
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String(PERSIAN_DIGITS.indexOf(digit)))
    .replace(BIDI_MARKS, '');
  const normalized = ascii.replace(/,/g, '').replace(/[^\d.-]/g, '');
  if (!normalized) return null;
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}

function cellText(cell: Element | undefined | null): string {
  return decodeEntities(cell?.textContent ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function priceIn(cell: Element | undefined | null): number | null {
  if (!cell) return null;
  const figures = cell.getElementsByTagName('span');
  for (let index = 0; index < figures.length; index += 1) {
    const figure = figures[index];
    if (figure?.getAttribute('data-testid') === 'price-figure') {
      return parseMarketNumber(figure.textContent);
    }
  }
  return null;
}

function gapDirection(cell: Element | undefined | null): IsaghaGapDirection | null {
  const direction = cell?.getAttribute('data-gap')?.toLowerCase();
  return direction === 'positive' || direction === 'negative' ? direction : null;
}

function rowType(unit: string): IsaghaPriceType {
  if (unit === 'pound') return 'coin';
  if (unit === 'ounce') return 'ounce';
  return 'gram';
}

/** Direct `<td>` children, so a nested table can never shift the columns. */
function rowCells(row: Element): Element[] {
  const cells: Element[] = [];
  const children = row.childNodes;
  for (let index = 0; index < children.length; index += 1) {
    const node = children[index];
    if (node && node.nodeType === 1 && node.nodeName.toLowerCase() === 'td') {
      cells.push(node as Element);
    }
  }
  return cells;
}

function parseTableBody(html: string): Element | null {
  const body = TBODY_PATTERN.exec(html)?.[1];
  if (!body) return null;

  const fragment = `<table>${body.replace(DIRECTIVE_ATTRS, '')}</table>`;
  try {
    const document = new DOMParser({
      // A malformed fragment must fail the whole parse instead of returning
      // half a row: `error`/`fatalError` throw and are caught below.
      onError: (level) => {
        if (level !== 'warning') throw new Error(level);
      },
    }).parseFromString(fragment, 'text/html');
    return document.getElementsByTagName('table')[0] ?? null;
  } catch {
    return null;
  }
}

/** `null` when the page does not contain a usable price table. */
export function parseIsaghaPrices(
  html: string,
  fetchedAt = Date.now(),
): IsaghaSnapshot | null {
  const table = parseTableBody(html);
  if (!table) return null;

  const rows: IsaghaPrice[] = [];
  const tableRows = table.getElementsByTagName('tr');
  for (let index = 0; index < tableRows.length; index += 1) {
    const row = tableRows[index];
    if (!row || row.getAttribute('data-testid') !== 'prices-row') continue;
    const unit = row.getAttribute('data-unit');
    if (!unit) continue;

    // The published table is the contract; a row with fewer cells is skipped
    // rather than aligned to the wrong column.
    const cells = rowCells(row);
    if (cells.length !== 7) continue;

    const [nameCell, sellCell, sellGapCell, buyCell, buyGapCell, changeCell, changePercentCell] =
      cells;
    if (!nameCell || !sellCell || !buyCell) continue;

    const sell = priceIn(sellCell);
    const buy = priceIn(buyCell);
    if (sell === null && buy === null) continue;

    rows.push({
      unit,
      name: cellText(nameCell),
      type: rowType(unit),
      karat: /^\d+$/.test(unit) ? Number(unit) : null,
      currency: cellText(sellCell).includes('$') ? 'USD' : 'EGP',
      sell,
      sellGap: priceIn(sellGapCell),
      sellGapDirection: gapDirection(sellGapCell),
      buy,
      buyGap: priceIn(buyGapCell),
      buyGapDirection: gapDirection(buyGapCell),
      change: parseMarketNumber(cellText(changeCell)),
      changePercent: parseMarketNumber(cellText(changePercentCell)),
    });
  }

  if (rows.length === 0) return null;
  return { source: 'iSagha', fetchedAt, rows };
}

function isFiniteOrNull(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value));
}

function isDirection(value: unknown): value is IsaghaGapDirection | null {
  return value === null || value === 'positive' || value === 'negative';
}

function isPriceRow(value: unknown): value is IsaghaPrice {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<IsaghaPrice>;
  return (
    typeof row.unit === 'string' &&
    typeof row.name === 'string' &&
    (row.type === 'gram' || row.type === 'coin' || row.type === 'ounce') &&
    (row.karat === null || typeof row.karat === 'number') &&
    (row.currency === 'EGP' || row.currency === 'USD') &&
    isFiniteOrNull(row.sell) &&
    isFiniteOrNull(row.buy) &&
    isFiniteOrNull(row.sellGap) &&
    isFiniteOrNull(row.buyGap) &&
    isFiniteOrNull(row.change) &&
    isFiniteOrNull(row.changePercent) &&
    isDirection(row.sellGapDirection) &&
    isDirection(row.buyGapDirection)
  );
}

/** Rejects a corrupted or outdated cache instead of displaying bad prices. */
export function parseIsaghaCache(raw: string | null): IsaghaSnapshot | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<IsaghaSnapshot> | null;
    if (!value || typeof value !== 'object') return null;
    if (value.source !== 'iSagha') return null;
    if (typeof value.fetchedAt !== 'number' || !Number.isFinite(value.fetchedAt)) return null;
    if (value.fetchedAt <= 0 || !Array.isArray(value.rows)) return null;
    const rows = value.rows.filter(isPriceRow);
    if (rows.length === 0) return null;
    return { source: 'iSagha', fetchedAt: value.fetchedAt, rows };
  } catch {
    return null;
  }
}

export function isIsaghaStale(snapshot: IsaghaSnapshot, now = Date.now()): boolean {
  return now - snapshot.fetchedAt >= ISAGHA_TTL_MS;
}

/** One gram of the requested karat, in EGP, at the dealer's buy price. */
export function isaghaGramPrice(
  snapshot: IsaghaSnapshot | null | undefined,
  karat: number,
): number | null {
  if (!snapshot || !Number.isFinite(karat) || karat <= 0) return null;
  const grams = snapshot.rows.filter(
    (row) =>
      row.type === 'gram' &&
      row.currency === 'EGP' &&
      typeof row.karat === 'number' &&
      (row.buy ?? row.sell) !== null,
  );
  if (grams.length === 0) return null;

  const exact = grams.find((row) => row.karat === karat);
  const reference =
    exact ??
    grams.reduce((nearest, row) =>
      Math.abs((row.karat ?? 0) - karat) < Math.abs((nearest.karat ?? 0) - karat)
        ? row
        : nearest,
    );
  const price = reference.buy ?? reference.sell;
  if (price === null || !reference.karat) return null;
  if (reference.karat === karat) return price;

  // A karat the site does not quote is scaled from the nearest published one.
  const scaled = (price * karat) / reference.karat;
  return Number.isFinite(scaled) && scaled > 0 ? scaled : null;
}

/**
 * Karats the savings panel leaves out. iSagha quotes 14, 18 and 22 as well, but
 * 21 and 24 are the local benchmarks used for valuation; the parser still keeps
 * every published row so the data stays complete.
 */
export const ISAGHA_HIDDEN_KARATS: readonly number[] = [14, 18, 22];

/** Rows the panel displays: all of them except the filtered karats. */
export function isaghaVisibleRows(
  snapshot: IsaghaSnapshot | null | undefined,
): IsaghaPrice[] {
  return (snapshot?.rows ?? []).filter(
    (row) =>
      !(
        row.type === 'gram' &&
        row.karat !== null &&
        ISAGHA_HIDDEN_KARATS.includes(row.karat)
      ),
  );
}

/** Gold pound in EGP, when the market publishes it. */
export function isaghaGoldPound(snapshot: IsaghaSnapshot | null | undefined): IsaghaPrice | null {
  return snapshot?.rows.find((row) => row.type === 'coin' && row.currency === 'EGP') ?? null;
}

/** Troy ounce in USD, the same benchmark the spot API quotes. */
export function isaghaOunce(snapshot: IsaghaSnapshot | null | undefined): IsaghaPrice | null {
  return snapshot?.rows.find((row) => row.type === 'ounce') ?? null;
}
