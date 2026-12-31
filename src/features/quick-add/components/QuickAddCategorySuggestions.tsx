import { Pressable, View } from 'react-native';

import { AppText, CategoryIcon } from '@/components/common';
import type { CategorySuggestion } from '@/features/quick-add/matching';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';

interface QuickAddCategorySuggestionsProps {
  suggestions: readonly CategorySuggestion[];
  onPick: (suggestion: CategorySuggestion) => void;
  label?: string;
  className?: string;
}

/**
 * Existing categories that match what the shopper typed, plus the category
 * inferred for the typed product. Tapping one fills the category field; the
 * screen still decides whether a name that matches nothing is created on save.
 */
export function QuickAddCategorySuggestions({
  suggestions,
  onPick,
  label,
  className = '',
}: QuickAddCategorySuggestionsProps) {
  const t = useStrings();
  const { palette } = useAppTheme();
  if (suggestions.length === 0) return null;

  return (
    <View className={className} testID="quick-add-category-suggestions">
      <AppText variant="caption" muted className="mb-2">
        {label ?? t.quickAddCategorySuggestions}
      </AppText>
      <View className="flex-row flex-wrap gap-2">
        {suggestions.map((suggestion) => (
          <Pressable
            key={suggestion.id}
            accessibilityRole="button"
            accessibilityLabel={suggestion.name}
            onPress={() => onPick(suggestion)}
            className="min-h-11 flex-row items-center gap-2 rounded-full border px-3 active:opacity-70"
            style={{ borderColor: palette.border, backgroundColor: palette.surface }}
            testID={`quick-add-category-suggestion-${suggestion.id}`}
          >
            <CategoryIcon icon={suggestion.icon} color={suggestion.color} size={24} />
            <AppText variant="caption">{suggestion.name}</AppText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
