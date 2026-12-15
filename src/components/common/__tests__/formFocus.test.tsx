import type { RefObject } from 'react';

import { nextFieldAfter, type FieldHandle } from '@/components/common/formFocus';

function field(mounted = true) {
  const focus = jest.fn();
  const blur = jest.fn();
  const ref = {
    current: mounted ? { focus, blur } : null,
  } as unknown as RefObject<FieldHandle | null>;
  return { ref, focus, blur };
}

describe('form focus order', () => {
  it('returns the field below the one that submitted', () => {
    const first = field();
    const second = field();
    const third = field();

    expect(nextFieldAfter([first.ref, second.ref, third.ref], first.ref)).toBe(second.ref);
    expect(nextFieldAfter([first.ref, second.ref, third.ref], second.ref)).toBe(third.ref);
  });

  it('returns null on the last field, so the keyboard closes instead', () => {
    const first = field();
    const last = field();

    expect(nextFieldAfter([first.ref, last.ref], last.ref)).toBeNull();
  });

  it('skips a field that is not mounted, as a sheet editor leaves the order', () => {
    const first = field();
    const removed = field(false);
    const third = field();

    expect(nextFieldAfter([first.ref, removed.ref, third.ref], first.ref)).toBe(third.ref);
  });

  it('ignores a field that is not part of the order', () => {
    const first = field();
    const stranger = field();

    expect(nextFieldAfter([first.ref], stranger.ref)).toBeNull();
  });
});
