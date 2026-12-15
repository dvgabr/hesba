import { useCallback, useMemo, useState } from 'react';

import { Pressable, StyleSheet, View } from 'react-native';
import { Alert } from '@/components/common/Alert';

import {
  AppText,
  BackToHomeButton,
  Card,
  ProgressBar,
  Screen,
  ScreenHeader,
  SkeletonList,
  StatePanel,
  TextField,
} from '@/components/common';
import { categoryName, setCategoryBudget } from '@/features/categories/repository';
import { useCategories } from '@/features/categories/useCategories';
import { useAllPurchases } from '@/features/purchases/useAllPurchases';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import { usePreferencesStore } from '@/store/preferences';
import { useSessionStore } from '@/store/session';
import { budgetRows, budgetTotals, parseBudgetInput } from '@/utils/budgets';
import { monthKey } from '@/utils/dates';
import { formatMoney, fromMinor } from '@/utils/money';

/** What the owner typed, kept per category until it is saved. */
type Drafts = Record<string, string>;

export default function BudgetsScreen() {
  const t = useStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const currency = usePreferencesStore((state) => state.currency);
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const { categories, loading } = useCategories(householdId);
  const { purchases } = useAllPurchases(householdId);
  const [drafts, setDrafts] = useState<Drafts>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const key = monthKey(new Date());
  const rows = useMemo(() => budgetRows(categories, purchases, key), [categories, key, purchases]);
  const totals = useMemo(() => budgetTotals(rows), [rows]);
  const spentByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of rows) map.set(row.categoryId, row.spentMinor);
    return map;
  }, [rows]);

  const save = useCallback(
    async (categoryId: string) => {
      const raw = drafts[categoryId];
      if (raw === undefined) return;
      const parsed = parseBudgetInput(raw);
      if (parsed === undefined) {
        Alert.alert(t.budgets, t.budgetInvalid);
        return;
      }
      setSavingId(categoryId);
      try {
        await setCategoryBudget(categoryId, parsed);
        setDrafts((current) => {
          const next = { ...current };
          delete next[categoryId];
          return next;
        });
      } catch (error) {
        Alert.alert(t.saveError, friendlyError(error, t.saveError, t.errors));
      } finally {
        setSavingId(null);
      }
    },
    [drafts, t],
  );

  return (
    <Screen>
      <BackToHomeButton />
      <ScreenHeader title={t.budgets} subtitle={t.budgetsHint} eyebrow={t.settings} />

      <Card className="mb-4">
        <View className="flex-row items-end justify-between">
          <View>
            <AppText variant="caption" muted>
              {t.budgetSpent}
            </AppText>
            <AppText variant="title" className="mt-1">
              {formatMoney(totals.spentMinor, currency)}
            </AppText>
          </View>
          <View className="items-end">
            <AppText variant="caption" muted>
              {t.budgetTotal}
            </AppText>
            <AppText variant="body" className="mt-1 font-medium">
              {formatMoney(totals.budgetMinor, currency)}
            </AppText>
          </View>
        </View>
        <View className="mt-3">
          <ProgressBar
            value={totals.spentMinor}
            max={Math.max(1, totals.budgetMinor)}
            color={totals.over ? palette.danger : palette.primary}
            height={8}
            testID="budget-total-bar"
          />
        </View>
        {totals.over ? (
          <AppText variant="caption" className="mt-2" style={{ color: palette.danger }}>
            {t.budgetOverTotal}
          </AppText>
        ) : null}
      </Card>

      {loading ? (
        <SkeletonList count={5} />
      ) : categories.length === 0 ? (
        <StatePanel title={t.noCategories} message={t.noCategoriesHint} />
      ) : (
        <Card padded={false}>
          {categories.map((category, index) => {
            const displayName = categoryName(category, language);
            const draft = drafts[category.id];
            const stored = category.monthlyBudgetMinor;
            const value = draft ?? (stored ? String(fromMinor(stored)) : '');
            const spent = spentByCategory.get(category.id) ?? 0;
            const over = stored !== undefined && spent > stored;
            return (
              <View
                key={category.id}
                className="px-4 py-3"
                style={
                  index > 0
                    ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.border }
                    : undefined
                }
                testID={`budget-row-${category.id}`}
              >
                <View className="flex-row items-center gap-3">
                  <View className="min-w-0 flex-1">
                    <AppText variant="body" className="font-medium" numberOfLines={1}>
                      {displayName}
                    </AppText>
                    <AppText
                      variant="caption"
                      muted={!over}
                      className="text-[12px]"
                      style={over ? { color: palette.danger } : undefined}
                    >
                      {stored
                        ? `${formatMoney(spent, currency)} / ${formatMoney(stored, currency)}`
                        : t.budgetNotSet}
                    </AppText>
                  </View>
                  <View className="w-32">
                    <TextField
                      label=""
                      value={value}
                      onChangeText={(text) =>
                        setDrafts((current) => ({ ...current, [category.id]: text }))
                      }
                      onBlur={() => void save(category.id)}
                      onSubmitEditing={() => void save(category.id)}
                      editable={savingId !== category.id}
                      keyboardType="decimal-pad"
                      placeholder={t.budgetAmount}
                      containerClassName="mb-0"
                      testID={`budget-input-${category.id}`}
                    />
                  </View>
                </View>
                {stored ? (
                  <View className="mt-2">
                    <ProgressBar
                      value={spent}
                      max={Math.max(1, stored)}
                      color={over ? palette.danger : palette.primary}
                      testID={`budget-bar-${category.id}`}
                    />
                  </View>
                ) : null}
              </View>
            );
          })}
        </Card>
      )}

      <Pressable
        onPress={() => setDrafts({})}
        className="mt-4 items-center"
        accessibilityRole="button"
        testID="budget-reset-drafts"
      >
        <AppText variant="caption" muted>
          {t.budgetTapToSave}
        </AppText>
      </Pressable>
    </Screen>
  );
}
