import { Platform } from 'react-native';

import { endTextAlign, inputTextAlign, startTextAlign } from '@/utils/textAlign';

describe('text alignment helpers', () => {
  it('mirrors native paragraph alignment because Fabric swaps left/right for RTL', () => {
    expect(startTextAlign(true)).toBe('left');
    expect(endTextAlign(true)).toBe('right');
  });

  it('keeps physical paragraph alignment in LTR', () => {
    expect(startTextAlign(false)).toBe('left');
    expect(endTextAlign(false)).toBe('right');
  });

  it('uses physical CSS alignment on web, which is never mirrored', () => {
    const platform = Platform as unknown as { OS: string };
    const original = platform.OS;
    platform.OS = 'web';
    try {
      expect(startTextAlign(true)).toBe('right');
      expect(endTextAlign(true)).toBe('left');
    } finally {
      platform.OS = original;
    }
  });

  it('aligns text inputs physically on every platform', () => {
    expect(inputTextAlign(true)).toBe('right');
    expect(inputTextAlign(false)).toBe('left');

    const platform = Platform as unknown as { OS: string };
    const original = platform.OS;
    platform.OS = 'web';
    try {
      expect(inputTextAlign(true)).toBe('right');
    } finally {
      platform.OS = original;
    }
  });
});
