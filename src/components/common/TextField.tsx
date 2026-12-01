import { TextInput, View, type TextInputProps } from 'react-native';

import { AppText } from './AppText';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage } from '@/hooks/useStrings';

interface TextFieldProps extends Omit<TextInputProps, 'onChangeText'> {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  error?: string;
}

export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
  autoCapitalize = 'sentences',
  error,
  testID,
  ...props
}: TextFieldProps) {
  const { palette } = useAppTheme();
  const language = useLanguage();

  return (
    <View className="mb-4">
      <AppText variant="caption" className="mb-2 font-medium">
        {label}
      </AppText>
      <TextInput
        {...props}
        testID={testID}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={palette.textMuted}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        accessibilityLabel={label}
        className="min-h-12 rounded-xl border px-4 py-3 text-base"
        style={{
          backgroundColor: palette.surface,
          borderColor: error ? palette.danger : palette.border,
          color: palette.text,
          writingDirection: language === 'ar' ? 'rtl' : 'ltr',
        }}
      />
      {error ? (
        <AppText variant="caption" className="mt-1" style={{ color: palette.danger }}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}
