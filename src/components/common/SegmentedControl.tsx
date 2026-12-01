import { Pressable, View } from 'react-native';

import { AppText } from './AppText';
import { useAppTheme } from '@/hooks/useAppTheme';

export interface Segment<T extends string> {
  value: T;
  label: string;
  color?: string;
}

interface SegmentedControlProps<T extends string> {
  value: T;
  options: readonly Segment<T>[];
  onChange: (value: T) => void;
  testID?: string;
  className?: string;
}

/** One chip style for every list filter, sort order and outcome picker. */
export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  testID,
  className = 'mb-5',
}: SegmentedControlProps<T>) {
  const { palette } = useAppTheme();

  return (
    <View className={`flex-row flex-wrap gap-2 ${className}`} testID={testID}>
      {options.map((option) => {
        const selected = value === option.value;
        const accent = option.color ?? palette.primary;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            className="rounded-full border px-3 py-2"
            style={{
              borderColor: selected ? accent : palette.border,
              backgroundColor: selected ? `${accent}1F` : palette.surface,
            }}
          >
            <AppText variant="caption" style={{ color: selected ? accent : palette.text }}>
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
