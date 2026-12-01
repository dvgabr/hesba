import { useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  BackToHomeButton,
  Card,
  CategoryIcon,
  PrimaryButton,
  Screen,
  ScreenHeader,
  StatePanel,
  TextField,
} from '@/components/common';
import {
  CATEGORY_COLOR_OPTIONS,
  CATEGORY_ICON_OPTIONS,
} from '@/constants/categories';
import {
  createCategory,
  deleteCategory,
  updateCategory,
  categoryName,
} from '@/features/categories/repository';
import { useCategories } from '@/features/categories/useCategories';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import { useSessionStore } from '@/store/session';
import type { Category } from '@/types';

type FormState =
  | { mode: 'create' }
  | { mode: 'edit'; category: Category }
  | null;

const initialIcon = CATEGORY_ICON_OPTIONS[0]?.icon ?? 'basket';
const initialColor = CATEGORY_COLOR_OPTIONS[0] ?? '#2C8A6B';

export default function CategoriesScreen() {
  const t = useStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const { categories, loading } = useCategories(householdId);
  const [form, setForm] = useState<FormState>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<string>(initialIcon);
  const [color, setColor] = useState<string>(initialColor);
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setName('');
    setIcon(initialIcon);
    setColor(initialColor);
    setForm({ mode: 'create' });
  };

  const openEdit = (category: Category) => {
    setName(categoryName(category, language));
    setIcon(category.icon);
    setColor(category.color);
    setForm({ mode: 'edit', category });
  };

  const closeForm = () => {
    if (!saving) setForm(null);
  };

  const save = async () => {
    if (!form) return;
    setSaving(true);
    try {
      const values = { name, icon, color };
      if (form.mode === 'edit') {
        await updateCategory(form.category.id, values);
      } else {
        await createCategory(values);
      }
      setForm(null);
      Alert.alert(t.categories, t.saved);
    } catch (error) {
      Alert.alert(t.saveError, friendlyError(error, t.saveError));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (category: Category) => {
    try {
      await deleteCategory(category.id);
    } catch (error) {
      Alert.alert(t.deleteCategory, friendlyError(error, t.categoryInUse));
    }
  };

  const confirmDelete = (category: Category) => {
    Alert.alert(t.confirmDeleteCategory, categoryName(category, language), [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.deleteCategory,
        style: 'destructive',
        onPress: () => void remove(category),
      },
    ]);
  };

  return (
    <Screen testID="categories-screen">
      <BackToHomeButton />
      <ScreenHeader
        title={t.categories}
        subtitle={t.manageCategoriesHint}
        action={<PrimaryButton label={t.newCategory} onPress={openCreate} testID="new-category-button" />}
      />

      {form ? (
        <Card className="mb-5">
          <AppText variant="heading" className="mb-4">
            {form.mode === 'edit' ? t.editCategory : t.newCategory}
          </AppText>
          <TextField
            label={t.categoryName}
            value={name}
            onChangeText={setName}
            testID="category-name-input"
          />

          <AppText variant="caption" muted className="mb-2 mt-4">
            {t.icon}
          </AppText>
          <View className="mb-4 flex-row flex-wrap gap-2">
            {CATEGORY_ICON_OPTIONS.map((option) => {
              const selected = option.icon === icon;
              return (
                <Pressable
                  key={option.icon}
                  accessibilityRole="button"
                  accessibilityLabel={option.label}
                  onPress={() => setIcon(option.icon)}
                  className="items-center rounded-xl border p-2"
                  style={{
                    borderColor: selected ? color : palette.border,
                    backgroundColor: selected ? `${color}18` : palette.surface,
                  }}
                  testID={`category-icon-${option.icon}`}
                >
                  <CategoryIcon icon={option.icon} color={selected ? color : palette.textMuted} size={32} />
                  <AppText variant="caption" className="mt-1" style={{ fontSize: 10 }}>
                    {option.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <AppText variant="caption" muted className="mb-2">
            {t.color}
          </AppText>
          <View className="mb-5 flex-row flex-wrap gap-2">
            {CATEGORY_COLOR_OPTIONS.map((option) => (
              <Pressable
                key={option}
                accessibilityRole="button"
                accessibilityLabel={option}
                onPress={() => setColor(option)}
                className="h-9 w-9 rounded-full border-2"
                style={{
                  backgroundColor: option,
                  borderColor: option === color ? palette.text : palette.border,
                }}
                testID={`category-color-${option}`}
              />
            ))}
          </View>

          <View className="flex-row gap-2">
            <View className="flex-1">
              <PrimaryButton
                label={t.cancel}
                variant="secondary"
                onPress={closeForm}
                disabled={saving}
                testID="cancel-category-button"
              />
            </View>
            <View className="flex-1">
              <PrimaryButton
                label={t.save}
                loading={saving}
                onPress={() => void save()}
                testID="save-category-button"
              />
            </View>
          </View>
        </Card>
      ) : null}

      {loading ? (
        <StatePanel title={t.loading} kind="loading" />
      ) : categories.length === 0 ? (
        <StatePanel
          title={t.noCategories}
          message={t.noCategoriesHint}
          actionLabel={t.newCategory}
          onAction={openCreate}
        />
      ) : (
        <Card padded={false}>
          {categories.map((category, index) => (
            <View
              key={category.id}
              className="flex-row items-center gap-3 px-4 py-3"
              style={
                index > 0
                  ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.border }
                  : undefined
              }
              testID={`category-row-${category.id}`}
            >
              <CategoryIcon icon={category.icon} color={category.color} size={36} />
              <AppText variant="body" className="min-w-0 flex-1 font-medium" numberOfLines={1}>
                {categoryName(category, language)}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t.edit} ${categoryName(category, language)}`}
                onPress={() => openEdit(category)}
                className="h-9 w-9 items-center justify-center rounded-full active:opacity-70"
                style={{ backgroundColor: palette.surfaceMuted }}
                testID={`edit-category-${category.id}`}
              >
                <Ionicons name="pencil-outline" size={16} color={palette.primary} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t.deleteCategory} ${categoryName(category, language)}`}
                onPress={() => confirmDelete(category)}
                className="h-9 w-9 items-center justify-center rounded-full active:opacity-70"
                style={{ backgroundColor: palette.surfaceMuted }}
                testID={`delete-category-${category.id}`}
              >
                <Ionicons name="trash-outline" size={16} color={palette.danger} />
              </Pressable>
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}
