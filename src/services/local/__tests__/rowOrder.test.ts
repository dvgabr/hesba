import { assignOrders } from '@/services/local/rowOrder';

const orders = (ids: string[], previous: Record<string, number>) =>
  assignOrders(ids, new Map(Object.entries(previous)));

describe('assignOrders', () => {
  it('numbers a fresh list in order', () => {
    expect(orders(['a', 'b', 'c'], {}).ords).toEqual([0, 1, 2]);
  });

  it('keeps every number when nothing moved', () => {
    expect(orders(['a', 'b', 'c'], { a: 0, b: 1, c: 2 }).ords).toEqual([0, 1, 2]);
  });

  it('puts a new first record before the old first without touching the rest', () => {
    const { ords } = orders(['new', 'a', 'b'], { a: 0, b: 1 });
    expect(ords.slice(1)).toEqual([0, 1]);
    expect(ords[0]).toBeLessThan(0);
  });

  it('appends after the last record', () => {
    expect(orders(['a', 'b', 'new'], { a: 0, b: 1 }).ords).toEqual([0, 1, 2]);
  });

  it('places an inserted record between its neighbours', () => {
    const { ords } = orders(['a', 'mid', 'b'], { a: 0, b: 1 });
    expect(ords[0]).toBe(0);
    expect(ords[2]).toBe(1);
    expect(ords[1]).toBeGreaterThan(0);
    expect(ords[1]).toBeLessThan(1);
  });

  it('spreads several inserted records evenly in one gap', () => {
    const { ords } = orders(['a', 'x', 'y', 'b'], { a: 0, b: 1 });
    expect(ords[1]).toBeLessThan(ords[2]!);
    expect(ords.every((value, index) => index === 0 || value > ords[index - 1]!)).toBe(true);
  });

  it('treats a reordered record as moved and keeps the order strictly increasing', () => {
    const { ords } = orders(['b', 'a', 'c'], { a: 0, b: 1, c: 2 });
    expect(ords.every((value, index) => index === 0 || value > ords[index - 1]!)).toBe(true);
  });

  it('renumbers everything when a gap runs out of precision', () => {
    const result = orders(['a', 'mid', 'b'], { a: 0, b: 1e-9 });
    expect(result.renumbered).toBe(true);
    expect(result.ords).toEqual([0, 1, 2]);
  });

  it('survives many inserts in the same place without losing order', () => {
    let ids = ['a', 'b'];
    let previous = new Map([['a', 0], ['b', 1]]);
    for (let n = 0; n < 200; n += 1) {
      ids = ['a', `n${n}`, ...ids.slice(1)];
      const { ords } = assignOrders(ids, previous);
      expect(ords.every((value, index) => index === 0 || value > ords[index - 1]!)).toBe(true);
      previous = new Map(ids.map((id, index) => [id, ords[index]!]));
    }
  });
});
