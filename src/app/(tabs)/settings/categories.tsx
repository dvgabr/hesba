import { useState } from 'react';

import { Alert, Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  BackToHomeButton,
  Card,
  CategoryIcon,
  IconButton,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SkeletonList,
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
const initialColor = CATEGORY_COLOR_OPTIONS[0] ?? '#187A5B';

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
        action={
          <PrimaryButton
            label={t.newCategory}
            icon="add"
            size="sm"
            onPress={openCreate}
            testID="new-category-button"
          />
        }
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

          <AppText variant="caption" className="mb-2 mt-5 font-medium">
            {t.icon}
          </AppText>
          <View className="-mx-1 mb-4 flex-row flex-wrap">
            {CATEGORY_ICON_OPTIONS.map((option) => {
              const selected = option.icon === icon;
              return (
                <View key={option.icon} className="w-1/4 p-1">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={option.label}
                    accessibilityState={{ selected }}
                    onPress={() => setIcon(option.icon)}
                    className="items-center justify-start rounded-xl border px-1 py-2"
                    style={{
                      borderColor: selected ? color : palette.border,
                      backgroundColor: selected ? `${color}18` : palette.surface,
                    }}
                    testID={`category-icon-${option.icon}`}
                  >
                    <CategoryIcon
                      icon={option.icon}
                      color={selected ? color : palette.textMuted}
                      size={32}
                    />
                    <AppText
                      variant="caption"
                      numberOfLines={1}
                      className="mt-1 text-center"
                      style={{ fontSize: 10, lineHeight: 14 }}
                    >
                      {option.label}
                    </AppText>
                  </Pressable>
                </View>
              );
            })}
          </View>

          <AppText variant="caption" className="mb-2 font-medium">
            {t.color}
          </AppText>
          <View className="-mx-1 mb-5 flex-row flex-wrap">
            {CATEGORY_COLOR_OPTIONS.map((option) => {
              const selected = option === color;
              return (
                <View key={option} className="p-1">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={option}
                    accessibilityState={{ selected }}
                    onPress={() => setColor(option)}
                    className="h-9 w-9 rounded-full"
                    style={{
                      backgroundColor: option,
                      borderColor: selected ? palette.text : palette.border,
                      borderWidth: selected ? 3 : 1,
                    }}
                    testID={`category-color-${option}`}
                  />
                </View>
              );
            })}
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
        <SkeletonList count={4} />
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
              <IconButton
                icon="pencil-outline"
                label={`${t.edit} ${categoryName(category, language)}`}
                tone="primary"
                size="sm"
                onPress={() => openEdit(category)}
                testID={`edit-category-${category.id}`}
              />
              <IconButton
                icon="trash-outline"
                label={`${t.deleteCategory} ${categoryName(category, language)}`}
                tone="danger"
                size="sm"
                onPress={() => confirmDelete(category)}
                testID={`delete-category-${category.id}`}
              />
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}
