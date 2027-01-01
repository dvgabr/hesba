import { memo } from "react";

import { Ionicons } from "@expo/vector-icons";
import { Pressable, ScrollView, View } from "react-native";

import { AppText, CategoryIcon } from "@/components/common";
import { useAppTheme } from "@/hooks/useAppTheme";
import { useLanguage, useStrings } from "@/hooks/useStrings";
import { QUANTITY_UNITS, type Category, type QuantityUnit } from "@/types";
import { unitLabel } from "@/constants/units";
import { categoryName } from "@/features/categories/repository";

interface Choice {
  value: string;
  label: string;
}

function ChoiceChips({
  choices,
  value,
  onChange,
  testID,
  scrollable = false,
}: {
  choices: Choice[];
  value: string | undefined;
  onChange: (value: string) => void;
  testID: string;
  scrollable?: boolean;
}) {
  const { palette } = useAppTheme();
  const chips = choices.map((choice) => {
    const selected = value === choice.value;
    return (
      <Pressable
        key={choice.value}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        onPress={() => onChange(choice.value)}
        className="min-h-10 items-center justify-center rounded-full border px-3.5 py-2 active:opacity-75"
        style={{
          borderColor: selected ? palette.primary : palette.border,
          backgroundColor: selected ? `${palette.primary}1A` : palette.surface,
        }}
      >
        <AppText
          variant="caption"
          className={selected ? "font-semibold" : ""}
          style={{ color: selected ? palette.primary : palette.textMuted }}
        >
          {choice.label}
        </AppText>
      </Pressable>
    );
  });

  if (scrollable) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: 8 }}
        style={{ flexGrow: 0 }}
        testID={testID}
      >
        {chips}
      </ScrollView>
    );
  }

  return (
    <View className="flex-row flex-wrap gap-2" testID={testID}>
      {chips}
    </View>
  );
}

export const UnitPicker = memo(function UnitPicker({
  value,
  onChange,
  units = QUANTITY_UNITS,
}: {
  value: QuantityUnit;
  onChange: (unit: QuantityUnit) => void;
  /** Restrict the offered units; defaults to every unit. */
  units?: readonly QuantityUnit[];
}) {
  const t = useStrings();
  const language = useLanguage();
  return (
    <ChoiceChips
      testID="unit-picker"
      scrollable
      value={value}
      onChange={(next) => onChange(next as QuantityUnit)}
      choices={units.map((unit) => ({
        value: unit,
        label:
          unit === "other"
            ? t.customUnit
            : unitLabel(unit, undefined, language),
      }))}
    />
  );
});

export const CategoryPicker = memo(function CategoryPicker({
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
            accessibilityState={{ selected }}
            onPress={() => onChange(category.id)}
            className="w-[31%] min-h-[88px] items-center justify-center rounded-xl border p-2.5 active:opacity-80"
            style={{
              borderColor: selected ? category.color : palette.border,
              backgroundColor: selected
                ? `${category.color}1A`
                : palette.surface,
            }}
          >
            <View className="flex-1 items-center justify-center">
              <CategoryIcon
                icon={category.icon}
                color={category.color}
                size={34}
              />

              <AppText
                variant="caption"
                className="mt-2 w-full text-center text-[12px] leading-[16px] font-medium"
                numberOfLines={2}
                style={{ color: selected ? category.color : palette.text }}
              >
                {categoryName(category, language)}
              </AppText>
              {selected ? (
                <View
                  className="absolute end-0 top-0 h-4 w-4 items-center justify-center rounded-full"
                  style={{ backgroundColor: category.color }}
                >
                  <Ionicons name="checkmark" size={11} color="#FFFFFF" />
                </View>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
});
