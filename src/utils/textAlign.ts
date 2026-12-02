import { Platform } from 'react-native';

/**
 * Text alignment helpers for Arabic (RTL) layouts.
 *
 * React Native's new architecture mirrors left/right alignment for text that
 * resolves to an RTL paragraph (`RCTResolveTextAlignment` on iOS and
 * `TextAttributeProps.getTextAlignment` / `TextLayoutManager` on Android), so
 * `'right'` ends up on the left. On web, CSS alignment stays physical and is
 * never mirrored. These helpers hide that difference for `<Text>`.
 *
 * Text inputs are the exception: their alignment is applied physically on all
 * three platforms, so they use `inputTextAlign` instead.
 */

/** Aligns paragraph text to the reading-start edge: left in LTR, right in RTL. */
export function startTextAlign(isRtl: boolean): 'left' | 'right' {
  if (!isRtl) return 'left';
  return Platform.OS === 'web' ? 'right' : 'left';
}

/** Aligns paragraph text to the trailing edge: right in LTR, left in RTL. */
export function endTextAlign(isRtl: boolean): 'left' | 'right' {
  if (!isRtl) return 'right';
  return Platform.OS === 'web' ? 'left' : 'right';
}

/**
 * Aligns text input content physically: right in RTL, left in LTR.
 *
 * `TextInput` does not mirror the value the way `<Text>` does — Android maps
 * `textAlign` straight to `Gravity.LEFT/RIGHT` and iOS applies the paragraph
 * alignment without an RTL layout direction — so the physical value is needed
 * on every platform.
 */
export function inputTextAlign(isRtl: boolean): 'left' | 'right' {
  return isRtl ? 'right' : 'left';
}
