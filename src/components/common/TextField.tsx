import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { TextInput, View, type TextInputProps } from 'react-native';

import { AppText } from './AppText';
import { useFormFocus, type FieldHandle } from './formFocus';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage } from '@/hooks/useStrings';
import { inputTextAlign } from '@/utils/textAlign';

type IconName = ComponentProps<typeof Ionicons>['name'];

interface TextFieldProps extends Omit<TextInputProps, 'onChangeText'> {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  error?: string;
  /** Override the text direction, e.g. for an English name inside an Arabic UI. */
  direction?: 'ltr' | 'rtl' | 'auto';
  hint?: string;
  icon?: IconName;
  rightAccessory?: ReactNode;
  /** Replaces the default `mb-4` spacing, e.g. `mb-0` inside a Card section. */
  containerClassName?: string;
}

export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
  autoCapitalize = 'sentences',
  error,
  direction,
  hint,
  icon,
  rightAccessory,
  testID,
  containerClassName,
  onFocus,
  onBlur,
  onSubmitEditing,
  returnKeyType,
  editable = true,
  multiline,
  ...props
}: TextFieldProps) {
  const { palette } = useAppTheme();
  const language = useLanguage();
  const [focused, setFocused] = useState(false);
  const form = useFormFocus();
  const inputRef = useRef<FieldHandle>(null);
  // The last field of a form says "done"; every other one says "next".
  const [chainedKey, setChainedKey] = useState<TextInputProps['returnKeyType']>('next');
  // A field that sets its own key or handler is not part of the chain: a search
  // box keeps its search key and its own submit.
  const chained = Boolean(form) && !multiline && returnKeyType === undefined && !onSubmitEditing;

  useEffect(() => {
    if (!form) return undefined;
    return form.register(inputRef);
  }, [form]);
  // Ties the message to the input, so the error is announced with the field
  // instead of appearing as unrelated text under it.
  const generatedId = useId();
  const errorId = `${testID ?? generatedId}-error`;
  const writingDirection = direction ?? (language === 'ar' ? 'rtl' : 'ltr');
  const textAlign =
    writingDirection === 'auto' ? undefined : inputTextAlign(writingDirection === 'rtl');
  const borderColor = error
    ? palette.danger
    : focused
      ? palette.primary
      : palette.border;

  return (
    <View className={containerClassName ?? 'mb-4'}>
      <AppText variant="caption" className="mb-2 font-medium">
        {label}
      </AppText>
      <View
        className={`min-h-12 flex-row rounded-xl border px-3 ${multiline ? 'items-start' : 'items-center'}`}
        style={{
          backgroundColor: editable ? palette.surface : palette.surfaceMuted,
          borderColor,
        }}
      >
        {icon ? (
          <Ionicons
            name={icon}
            size={18}
            color={focused ? palette.primary : palette.textMuted}
            style={{ marginEnd: 8, marginTop: 10 }}
          />
        ) : null}
        <TextInput
          {...props}
          ref={inputRef}
          testID={testID}
          value={value}
          onChangeText={onChangeText}
          returnKeyType={chained ? chainedKey : returnKeyType}
          // Keep the keyboard open when moving on, instead of dismissing it
          // after every field.
          submitBehavior={multiline ? 'newline' : chained ? 'submit' : undefined}
          onSubmitEditing={(event) => {
            onSubmitEditing?.(event);
            if (chained) form?.focusNext(inputRef);
          }}
          onFocus={(event) => {
            setFocused(true);
            if (chained) setChainedKey(form?.hasNext(inputRef) ? 'next' : 'done');
            // Bring the field above the keyboard, which is what stops a form
            // from typing into a field nobody can see.
            form?.revealField(inputRef);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          editable={editable}
          placeholder={placeholder}
          placeholderTextColor={palette.textMuted}
          selectionColor={palette.primary}
          cursorColor={palette.primary}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          multiline={multiline}
          accessibilityLabel={label}
          accessibilityState={{ disabled: !editable }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={`flex-1 py-3 text-[15px] ${multiline ? 'min-h-[88px]' : 'min-h-12'}`}
          style={{
            color: palette.text,
            ...(multiline ? { textAlignVertical: 'top' as const } : null),
            // Keep the input's own layout direction in sync with its text so
            // scripts and the caret behave correctly while typing. Alignment is
            // physical for inputs (see `inputTextAlign`).
            direction: writingDirection === 'auto' ? undefined : writingDirection,
            writingDirection,
            textAlign,
          }}
        />
        {rightAccessory ? <View className="ms-2 mt-2">{rightAccessory}</View> : null}
      </View>
      {error ? (
        <View className="mt-1.5 flex-row items-start gap-1.5">
          <Ionicons name="alert-circle" size={13} color={palette.danger} style={{ marginTop: 2 }} />
          <AppText
            nativeID={errorId}
            accessibilityLiveRegion="polite"
            variant="caption"
            className="flex-1"
            style={{ color: palette.danger }}
          >
            {error}
          </AppText>
        </View>
      ) : hint ? (
        <AppText variant="caption" muted className="mt-1">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}
