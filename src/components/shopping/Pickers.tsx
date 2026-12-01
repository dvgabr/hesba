import { Pressable, View } from 'react-native';

import { AppText, CategoryIcon } from '@/components/common';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { QUANTITY_UNITS, type Category, type QuantityUnit } from '@/types';
import { unitLabel } from '@/constants/units';
import { categoryName } from '@/features/categories/repository';

interface Choice {
  value: string;
  label: string;
}

function ChoiceChips({
  choices,
  value,
  onChange,
  testID,
}: {
  choices: Choice[];
  value: string | undefined;
  onChange: (value: string) => void;
  testID: string;
}) {
  const { palette } = useAppTheme();
  return (
    <View className="flex-row flex-wrap gap-2" testID={testID}>
      {choices.map((choice) => {
        const selected = value === choice.value;
        return (
          <Pressable
            key={choice.value}
            accessibilityRole="button"
            onPress={() => onChange(choice.value)}
            className="rounded-full border px-3 py-2"
            style={{
              borderColor: selected ? palette.primary : palette.border,
              backgroundColor: selected ? `${palette.primary}1F` : palette.surface,
            }}
          >
            <AppText variant="caption" style={{ color: selected ? palette.primary : palette.text }}>
              {choice.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function UnitPicker({ value, onChange }: { value: QuantityUnit; onChange: (unit: QuantityUnit) => void }) {
  const t = useStrings();
  const language = useLanguage();
  return (
    <ChoiceChips
      testID="unit-picker"
      value={value}
      onChange={(next) => onChange(next as QuantityUnit)}
      choices={QUANTITY_UNITS.map((unit) => ({
        value: unit,
        label: unit === 'other' ? t.customUnit : unitLabel(unit, undefined, language),
      }))}
    />
  );
}

export function CategoryPicker({
  categories,
  value,
  onChange,
}: {
  categories: Category[];
  value: string;
  onChange: (categoryId: string) => void;
}) {
  const { palette } = useAppTheme();
  const language = useLanguage();

  return (
    <View className="flex-row flex-wrap gap-2" testID="category-picker">
      {categories.map((category) => {
        const selected = value === category.id;
        return (
          <Pressable
            key={category.id}
            accessibilityRole="button"
            onPress={() => onChange(category.id)}
            className="w-[31%] items-center rounded-2xl border p-3"
            style={{
              borderColor: selected ? category.color : palette.border,
              backgroundColor: selected ? `${category.color}1F` : palette.surface,
            }}
          >
            <CategoryIcon icon={category.icon} color={category.color} size={32} />
            <AppText variant="caption" className="mt-2 text-center" numberOfLines={2} style={{ color: selected ? category.color : palette.text }}>
              {categoryName(category, language)}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
