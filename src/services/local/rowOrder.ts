/**
 * Arrays in the store are ordered (newest first for most collections), and the
 * order is part of the data. Rows in SQLite carry a numeric `ord`. This keeps
 * an existing row's number when its relative order did not change, so adding a
 * record at the front of a long list writes one row instead of renumbering all
 * of them.
 */
export interface OrderResult {
  ords: number[];
  /** True when a gap ran out of precision and every row was renumbered. */
  renumbered: boolean;
}

const MIN_GAP = 1e-6;

export function assignOrders(ids: readonly string[], previous: ReadonlyMap<string, number>): OrderResult {
  const ords: (number | undefined)[] = new Array(ids.length).fill(undefined);

  // Keep the longest prefix-consistent run: known rows whose old numbers still
  // increase along the array. Anything out of sequence is treated as moved.
  let last = -Infinity;
  ids.forEach((id, index) => {
    const old = previous.get(id);
    if (old !== undefined && old > last) {
      ords[index] = old;
      last = old;
    }
  });

  for (let index = 0; index < ids.length; index += 1) {
    if (ords[index] !== undefined) continue;
    let start = index;
    while (index < ids.length && ords[index] === undefined) index += 1;
    // Rows start..index-1 are new or moved; place them between their neighbours.
    const before = start > 0 ? (ords[start - 1] as number) : undefined;
    const after = index < ids.length ? (ords[index] as number) : undefined;
    const count = index - start;
    for (let step = 0; step < count; step += 1) {
      let value: number;
      if (before === undefined && after === undefined) value = step;
      else if (before === undefined) value = (after as number) - (count - step);
      else if (after === undefined) value = before + (step + 1);
      else value = before + ((after - before) * (step + 1)) / (count + 1);
      ords[start + step] = value;
    }
    index -= 1;
  }

  const result = ords as number[];
  let tooTight = false;
  for (let index = 1; index < result.length; index += 1) {
    if (!(result[index]! - result[index - 1]! >= MIN_GAP)) {
      tooTight = true;
      break;
    }
  }
  if (tooTight) return { ords: ids.map((_, index) => index), renumbered: true };
  return { ords: result, renumbered: false };
}
