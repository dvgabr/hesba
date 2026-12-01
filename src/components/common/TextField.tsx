import { Text, TextInput, View, type TextInputProps } from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';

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

  return (
    <View className="mb-4">
      <Text className="mb-2 text-sm font-medium" style={{ color: palette.text }}>
        {label}
      </Text>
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
        }}
      />
      {error ? (
        <Text className="mt-1 text-sm" style={{ color: palette.danger }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
