import { useState } from 'react';

import { router } from 'expo-router';
import { Alert, View } from 'react-native';

import {
  AppText,
  Card,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SegmentedControl,
  TextField,
} from '@/components/common';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import { exportAllDataCsv } from '@/services/export/csv';
import { usePreferencesStore } from '@/store/preferences';
import { useSessionStore } from '@/store/session';
import { CURRENCIES, type CurrencyCode, type Language, type ThemePreference } from '@/types';
import { displayNameSchema } from '@/utils/validation';

export default function SettingsScreen() {
  const t = useStrings();
  const { isDark } = useAppTheme();
  const [exporting, setExporting] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const displayName = useSessionStore((state) => state.session.displayName);
  const setDisplayName = useSessionStore((state) => state.setDisplayName);
  const [nameDraft, setNameDraft] = useState(displayName);
  const theme = usePreferencesStore((state) => state.theme);
  const currency = usePreferencesStore((state) => state.currency);
  const language = usePreferencesStore((state) => state.language);
  const setTheme = usePreferencesStore((state) => state.setTheme);
  const setCurrency = usePreferencesStore((state) => state.setCurrency);
  const setLanguage = usePreferencesStore((state) => state.setLanguage);

  const startEditingName = () => {
    setNameDraft(displayName);
    setEditingName(true);
  };

  const cancelName = () => {
    setNameDraft(displayName);
    setEditingName(false);
  };

  const saveName = () => {
    const parsed = displayNameSchema.safeParse(nameDraft);
    if (!parsed.success) {
      Alert.alert(t.profile, parsed.error.issues[0]?.message ?? t.saveError);
      return;
    }
    setDisplayName(parsed.data);
    setEditingName(false);
    Alert.alert(t.profile, t.saved);
  };

  const exportData = async () => {
    setExporting(true);
    try {
      await exportAllDataCsv(displayName);
      Alert.alert(t.exportCsv, t.exportSuccess);
    } catch (error) {
      Alert.alert(t.exportCsv, friendlyError(error, t.exportError));
    } finally {
      setExporting(false);
    }
  };

  const themeOptions: { value: ThemePreference; label: string }[] = [
    { value: 'light', label: t.light },
    { value: 'dark', label: t.dark },
    { value: 'system', label: t.system },
  ];

  return (
    <Screen testID="settings-screen">
      <ScreenHeader title={t.settings} subtitle={t.tagline} />

      <Card className="mb-4">
        <View className="flex-row items-start justify-between gap-3">
          <View className="min-w-0 flex-1">
            <AppText variant="heading">{t.profile}</AppText>
            <AppText variant="title" className="mt-2" testID="display-name">
              {displayName}
            </AppText>
          </View>
          {editingName ? null : (
            <PrimaryButton
              label={t.edit}
              variant="secondary"
              onPress={startEditingName}
              testID="edit-name-button"
            />
          )}
        </View>
        {editingName ? (
          <View className="mt-4">
            <TextField
              label={t.yourName}
              value={nameDraft}
              onChangeText={setNameDraft}
              testID="display-name-input"
            />
            <AppText variant="caption" muted className="mb-3 mt-1">
              {t.nameHint}
            </AppText>
            <View className="flex-row gap-2">
              <View className="flex-1">
                <PrimaryButton label={t.cancel} variant="secondary" onPress={cancelName} testID="cancel-name-button" />
              </View>
              <View className="flex-1">
                <PrimaryButton label={t.save} onPress={saveName} testID="save-name-button" />
              </View>
            </View>
          </View>
        ) : null}
      </Card>

      <Card className="mb-4">
        <AppText variant="heading">{t.categories}</AppText>
        <AppText variant="caption" muted className="mb-3 mt-1">
          {t.manageCategoriesHint}
        </AppText>
        <PrimaryButton
          label={t.manageCategories}
          variant="secondary"
          onPress={() => router.push('/settings/categories')}
          testID="manage-categories-button"
        />
      </Card>

      <Card className="mb-4">
        <AppText variant="heading" className="mb-3">{t.theme}</AppText>
        <SegmentedControl value={theme} options={themeOptions} onChange={setTheme} />
        <AppText variant="caption" muted>{isDark ? t.dark : t.light}</AppText>
      </Card>

      <Card className="mb-4">
        <AppText variant="heading" className="mb-3">{t.language}</AppText>
        <SegmentedControl
          value={language}
          options={[
            { value: 'en' as Language, label: t.english },
            { value: 'ar' as Language, label: t.arabic },
          ]}
          onChange={(value: Language) => setLanguage(value)}
          testID="language-picker"
        />
      </Card>

      <Card className="mb-4">
        <AppText variant="heading" className="mb-3">{t.currency}</AppText>
        <SegmentedControl
          value={currency}
          options={CURRENCIES.map((value) => ({ value, label: value }))}
          onChange={(value: CurrencyCode) => setCurrency(value)}
        />
      </Card>

      <Card className="mb-4">
        <AppText variant="heading" className="mb-3">{t.exportCsv}</AppText>
        <AppText variant="caption" muted className="mb-3">
          {t.exportHint}
        </AppText>
        <PrimaryButton label={t.exportCsv} loading={exporting} onPress={() => void exportData()} testID="export-csv-button" />
      </Card>
    </Screen>
  );
}
