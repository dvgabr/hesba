import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { AppText } from './AppText';
import { useAppTheme } from '@/hooks/useAppTheme';

export interface Segment<T extends string> {
  value: T;
  label: string;
  color?: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
}

interface SegmentedControlProps<T extends string> {
  value: T;
  options: readonly Segment<T>[];
  onChange: (value: T) => void;
  testID?: string;
  className?: string;
  /** Horizontal chips keep long category lists usable on small screens. */
  scrollable?: boolean;
  /** `sm` is for secondary filters that should not compete with the content. */
  size?: 'sm' | 'md';
}

/** One chip style for every list filter, sort order and outcome picker. */
export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  testID,
  className = 'mb-5',
  scrollable = true,
  size = 'md',
}: SegmentedControlProps<T>) {
  const { palette } = useAppTheme();

  const chips = options.map((option) => {
    const selected = value === option.value;
    const accent = option.color ?? palette.primary;
    return (
      <Pressable
        key={option.value}
        accessibilityRole="button"
        accessibilityLabel={option.label}
        accessibilityState={{ selected }}
        onPress={() => onChange(option.value)}
        className={`flex-row items-center justify-center gap-1.5 rounded-full border active:opacity-75 ${
          size === 'sm' ? 'min-h-9 px-3 py-1.5' : 'min-h-10 px-4 py-2'
        }`}
        style={{
          borderColor: selected ? accent : palette.border,
          backgroundColor: selected ? `${accent}16` : palette.surface,
        }}
      >
        {option.icon ? (
          <Ionicons
            name={option.icon}
            size={size === 'sm' ? 13 : 15}
            color={selected ? accent : palette.textMuted}
          />
        ) : null}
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
