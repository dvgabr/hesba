import {
  ISAGHA_TTL_MS,
  isIsaghaStale,
  isaghaGoldPound,
  isaghaGramPrice,
  isaghaOunce,
  isaghaVisibleRows,
  parseIsaghaCache,
  parseIsaghaPrices,
  parseMarketNumber,
} from '@/utils/isagha';

/** Trimmed copy of the published markup, keeping the attributes we rely on. */
const TABLE_HTML = `
<div data-testid="prices-table-wrap">
  <table data-testid="prices-table" data-columns="7">
    <thead><tr><th>العيار</th><th>بيع</th><th>فجوة</th><th>شراء</th><th>فجوة</th><th>التغيير</th><th>%</th></tr></thead>
    <tbody>
      <tr class="bg-paper" data-testid="prices-row" data-unit="21" x-bind:hidden="unit !== '21'">
        <td><span><span>عيار 21</span></span></td>
        <td><span data-testid="price-figure">5940</span>ج.م</td>
        <td class="gap-positive" data-gap="positive"><span>▲</span><span data-testid="price-figure">233</span>ج.م</td>
        <td><span data-testid="price-figure">5885</span>ج.م</td>
        <td class="gap-positive" data-gap="positive"><span>▲</span><span data-testid="price-figure">189.25</span>ج.م</td>
        <td><span>&#9660;</span> ‎-5 ج.م</td>
        <td><span>&#9660;</span> ‎-0.08%</td>
      </tr>
      <tr class="bg-line" data-testid="prices-row" data-unit="pound">
        <td><span>جنيه ذهب</span></td>
        <td><span data-testid="price-figure">47520</span>ج.م</td>
        <td class="gap-positive" data-gap="positive"><span>▲</span><span data-testid="price-figure">1864</span>ج.م</td>
        <td><span data-testid="price-figure">47080</span>ج.م</td>
        <td class="gap-positive" data-gap="positive"><span>▲</span><span data-testid="price-figure">1514</span>ج.م</td>
        <td><span>&#9660;</span> ‎-40 ج.م</td>
        <td><span>&#9660;</span> ‎-0.08%</td>
      </tr>
      <tr class="bg-paper" data-testid="prices-row" data-unit="ounce">
        <td><span>أوقية الذهب</span></td>
        <td><span data-testid="price-figure">3753.34</span>$</td>
        <td>—</td>
        <td><span data-testid="price-figure">3753</span>$</td>
        <td>—</td>
        <td><span>&#9660;</span> ‎-0.7 $</td>
        <td><span>&#9660;</span> ‎-0.02%</td>
      </tr>
      <tr data-testid="prices-row" data-unit="24">
        <td>broken row</td>
        <td><span data-testid="price-figure">6788.5</span></td>
      </tr>
    </tbody>
  </table>
</div>
`;

describe('iSagha price parser', () => {
  it('reads every column of a price row', () => {
    const snapshot = parseIsaghaPrices(TABLE_HTML, 1_700_000_000_000);
    expect(snapshot).not.toBeNull();
    const rows = snapshot?.rows ?? [];
    expect(rows).toHaveLength(3);

    const gram = rows.find((row) => row.unit === '21');
    expect(gram).toMatchObject({
      name: 'عيار 21',
      type: 'gram',
      karat: 21,
      currency: 'EGP',
      sell: 5940,
      sellGap: 233,
      sellGapDirection: 'positive',
      buy: 5885,
      buyGap: 189.25,
      buyGapDirection: 'positive',
      change: -5,
      changePercent: -0.08,
    });

    const pound = rows.find((row) => row.unit === 'pound');
    expect(pound).toMatchObject({ type: 'coin', karat: null, buy: 47080, sell: 47520 });

    const ounce = rows.find((row) => row.unit === 'ounce');
    expect(ounce).toMatchObject({ type: 'ounce', currency: 'USD', buy: 3753, sell: 3753.34 });
    // Gap cells show an em dash when the site publishes no comparison.
    expect(ounce?.buyGap).toBeNull();
    expect(ounce?.sellGapDirection).toBeNull();

    expect(snapshot?.fetchedAt).toBe(1_700_000_000_000);
  });

  it('returns null instead of throwing when the table is missing or empty', () => {
    expect(parseIsaghaPrices('<html><body>maintenance</body></html>')).toBeNull();
    expect(parseIsaghaPrices('<table data-testid="prices-table"></table>')).toBeNull();
  });

  it('normalizes Arabic digits, bidi marks and separators', () => {
    expect(parseMarketNumber('‎-0.08%')).toBe(-0.08);
    expect(parseMarketNumber('٥٩٤٠ ج.م')).toBe(5940);
    expect(parseMarketNumber('۵,۹۴۰')).toBe(5940);
    expect(parseMarketNumber('—')).toBeNull();
    expect(parseMarketNumber('')).toBeNull();
    expect(parseMarketNumber('abc')).toBeNull();
  });

  it('hands the gram, pound and ounce rows to the UI helpers', () => {
    const snapshot = parseIsaghaPrices(TABLE_HTML);
    expect(isaghaGramPrice(snapshot, 21)).toBe(5885);
    // A karat the site does not quote is scaled from the nearest one.
    expect(isaghaGramPrice(snapshot, 12)).toBeCloseTo((5885 * 12) / 21, 6);
    expect(isaghaGramPrice(snapshot, 30)).toBeCloseTo((5885 * 30) / 21, 6);
    expect(isaghaGoldPound(snapshot)?.buy).toBe(47080);
    expect(isaghaOunce(snapshot)?.sell).toBe(3753.34);
    expect(isaghaGramPrice(null, 21)).toBeNull();
  });

  it('keeps 14, 18 and 22 out of the panel but in the snapshot', () => {
    const snapshot = parseIsaghaPrices(TABLE_HTML);
    if (!snapshot) throw new Error('fixture did not parse');

    const karat = (value: number) => ({
      unit: String(value),
      name: `عيار ${value}`,
      type: 'gram' as const,
      karat: value,
      currency: 'EGP' as const,
      sell: 5000,
      sellGap: 100,
      sellGapDirection: 'positive' as const,
      buy: 4900,
      buyGap: 80,
      buyGapDirection: 'positive' as const,
      change: 0,
      changePercent: -0.08,
    });
    const withAllKarats = { ...snapshot, rows: [14, 18, 21, 22, 24].map(karat) };

    // The parser stays faithful to the page: all five karats are kept.
    expect(withAllKarats.rows).toHaveLength(5);
    expect(isaghaVisibleRows(withAllKarats).map((row) => row.karat)).toEqual([21, 24]);
    expect(isaghaVisibleRows(withAllKarats)).toHaveLength(2);
    // The pound and the ounce are never filtered out.
    expect(isaghaVisibleRows(snapshot).map((row) => row.unit)).toEqual([
      '21',
      'pound',
      'ounce',
    ]);
    expect(isaghaVisibleRows(null)).toEqual([]);
  });

  it('accepts a valid cache entry and rejects corrupted ones', () => {
    const snapshot = parseIsaghaPrices(TABLE_HTML, Date.now());
    expect(parseIsaghaCache(JSON.stringify(snapshot))).not.toBeNull();

    expect(parseIsaghaCache(null)).toBeNull();
    expect(parseIsaghaCache('not json')).toBeNull();
    expect(parseIsaghaCache(JSON.stringify({ source: 'other', rows: [] }))).toBeNull();
    expect(parseIsaghaCache(JSON.stringify({ ...snapshot, rows: [] }))).toBeNull();
    expect(
      parseIsaghaCache(
        JSON.stringify({
          ...snapshot,
          rows: [{ ...snapshot?.rows[0], sell: 'lots' }],
        }),
      ),
    ).toBeNull();
  });

  it('expires a snapshot after the refresh window', () => {
    const snapshot = parseIsaghaPrices(TABLE_HTML, 1_000) as NonNullable<
      ReturnType<typeof parseIsaghaPrices>
    >;
    expect(isIsaghaStale(snapshot, 1_000 + ISAGHA_TTL_MS - 1)).toBe(false);
    expect(isIsaghaStale(snapshot, 1_000 + ISAGHA_TTL_MS)).toBe(true);
  });
});
