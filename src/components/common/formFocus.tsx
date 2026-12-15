import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react';
import { findNodeHandle, type ScrollView, type TextInput } from 'react-native';

/** The native handle a mounted field or scroll view exposes. */
export type FieldHandle = ComponentRef<typeof TextInput>;
export type ScrollHandle = ComponentRef<typeof ScrollView>;

/**
 * Keyboard focus order for a form.
 *
 * Every field on a screen registers itself here, in the order it appears, so
 * pressing the keyboard's next key moves to the field below without any screen
 * wiring refs by hand. The same registry lets a focused field scroll itself
 * above the keyboard, which is what stops a form from typing into a hidden
 * input.
 */
export interface FormFocusApi {
  /** Adds a field to the order. Returns the function that removes it. */
  register: (ref: RefObject<FieldHandle | null>) => () => void;
  /** Focuses the next field below `ref`; false when it was the last one. */
  focusNext: (ref: RefObject<FieldHandle | null>) => boolean;
  /** True when another field sits below `ref`. */
  hasNext: (ref: RefObject<FieldHandle | null>) => boolean;
  /** Scrolls a field clear of the keyboard. */
  revealField: (ref: RefObject<FieldHandle | null>) => void;
}

/**
 * The field below `ref` in the order, skipping any that are not mounted.
 * Pure, so the chain can be tested without a screen.
 */
export function nextFieldAfter(
  fields: readonly RefObject<FieldHandle | null>[],
  ref: RefObject<FieldHandle | null>,
): RefObject<FieldHandle | null> | null {
  const index = fields.findIndex((entry) => entry === ref);
  if (index === -1) return null;
  for (let cursor = index + 1; cursor < fields.length; cursor += 1) {
    const candidate = fields[cursor];
    if (candidate?.current) return candidate;
  }
  return null;
}

const FormFocusContext = createContext<FormFocusApi | null>(null);

/** The form's focus order, or null when a field is not inside a screen. */
export function useFormFocus(): FormFocusApi | null {
  return useContext(FormFocusContext);
}

/**
 * Builds the focus order for one screen. `scrollRef` is the screen's scroll
 * view, used to bring a field into view when it takes focus.
 */
export function useFormFocusOrder(
  scrollRef: RefObject<ScrollHandle | null>,
): FormFocusApi {
  const fields = useRef<RefObject<FieldHandle | null>[]>([]);

  const register = useCallback((ref: RefObject<FieldHandle | null>) => {
    fields.current = [...fields.current, ref];
    return () => {
      fields.current = fields.current.filter((entry) => entry !== ref);
    };
  }, []);

  const nextRef = useCallback(
    (ref: RefObject<FieldHandle | null>) => nextFieldAfter(fields.current, ref),
    [],
  );

  const focusNext = useCallback(
    (ref: RefObject<FieldHandle | null>) => {
      const next = nextRef(ref);
      if (!next?.current) {
        ref.current?.blur();
        return false;
      }
      next.current.focus();
      return true;
    },
    [nextRef],
  );

  const hasNext = useCallback(
    (ref: RefObject<FieldHandle | null>) => nextRef(ref) !== null,
    [nextRef],
  );

  const revealField = useCallback(
    (ref: RefObject<FieldHandle | null>) => {
      const scroll = scrollRef.current;
      const input = ref.current;
      if (!scroll || !input) return;
      const handle = findNodeHandle(input);
      if (!handle) return;
      // Nudge the field above the keyboard with room for its label.
      const responder = scroll as unknown as {
        scrollResponderScrollNativeHandleToKeyboard?: (
          node: number,
          offset: number,
          preventNegativeScrollOffset: boolean,
        ) => void;
      };
      responder.scrollResponderScrollNativeHandleToKeyboard?.(handle, 96, true);
    },
    [scrollRef],
  );

  return useMemo(
    () => ({ register, focusNext, hasNext, revealField }),
    [register, focusNext, hasNext, revealField],
  );
}

export function FormFocusProvider({
  value,
  children,
}: {
  value: FormFocusApi;
  children: ReactNode;
}) {
  return <FormFocusContext.Provider value={value}>{children}</FormFocusContext.Provider>;
}
