import { Pressable, ScrollView, View } from 'react-native';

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
  /** Horizontal chips keep long category lists usable on small screens. */
  scrollable?: boolean;
}

/** One chip style for every list filter, sort order and outcome picker. */
export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  testID,
  className = 'mb-5',
  scrollable = true,
}: SegmentedControlProps<T>) {
  const { palette } = useAppTheme();

  const chips = options.map((option) => {
    const selected = value === option.value;
    const accent = option.color ?? palette.primary;
    return (
      <Pressable
        key={option.value}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        onPress={() => onChange(option.value)}
        className="min-h-10 flex-row items-center justify-center rounded-full border px-4 py-2 active:opacity-75"
        style={{
          borderColor: selected ? accent : palette.border,
          backgroundColor: selected ? `${accent}1F` : palette.surface,
        }}
      >
        <AppText
          variant="caption"
          numberOfLines={1}
          className={selected ? 'font-semibold' : ''}
          style={{ color: selected ? accent : palette.textMuted }}
        >
          {option.label}
        </AppText>
      </Pressable>
    );
  });

  if (!scrollable) {
    return (
      <View className={`flex-row flex-wrap gap-2 ${className}`} testID={testID}>
        {chips}
      </View>
    );
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ gap: 8 }}
      style={{ flexGrow: 0 }}
      className={className}
      testID={testID}
    >
      {chips}
    </ScrollView>
  );
}
