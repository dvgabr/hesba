import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/common';
import type { ProductSuggestion } from '@/features/quick-add/matching';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import type { CurrencyCode } from '@/types';
import { formatMoney } from '@/utils/money';

interface QuickAddSuggestionsProps {
  suggestions: readonly ProductSuggestion[];
  currency: CurrencyCode;
  onPick: (suggestion: ProductSuggestion) => void;
  className?: string;
}

/**
 * Products from the family's own catalogue that finish the name being typed.
 *
 * Tapping one rewrites the line or fills the field, so the chips never add an
 * item on their own.
 */
export function QuickAddSuggestions({
  suggestions,
  currency,
  onPick,
  className = 'mb-4',
}: QuickAddSuggestionsProps) {
  const t = useStrings();
  const { palette } = useAppTheme();
  if (suggestions.length === 0) return null;

  const correctionOnly = suggestions.every((suggestion) => suggestion.corrected);

  return (
    <View className={className} testID="quick-add-suggestions">
      <AppText variant="caption" muted className="mb-2">
        {correctionOnly ? t.quickAddDidYouMean : t.quickAddSuggestions}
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
            testID={`quick-add-suggestion-${suggestion.id}`}
          >
            <Ionicons
              name={suggestion.corrected ? 'checkmark-circle-outline' : 'add-circle-outline'}
              size={16}
              color={palette.primary}
            />
            <AppText variant="caption">{suggestion.name}</AppText>
            {suggestion.lastPriceMinor !== undefined ? (
              <AppText variant="caption" muted>
                {t.quickAddSuggestionPrice.replace(
                  '{price}',
                  formatMoney(suggestion.lastPriceMinor, currency),
                )}
              </AppText>
            ) : null}
          </Pressable>
        ))}
      </View>
    </View>
  );
}
