import { useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Alert, Pressable, View } from 'react-native';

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
import { replaceLocalData } from '@/services/local/db';
import { exportFullBackup, pickBackupFile } from '@/services/transfer/backup';
import { importShoppingListFromFile } from '@/services/transfer/listFiles';
import { backupSummary, backupToLocalData, type BackupFile } from '@/utils/backup';
import { COLORS } from '@/theme';
import { usePreferencesStore } from '@/store/preferences';
import { useSessionStore } from '@/store/session';
import { CURRENCIES, type CurrencyCode, type Language, type ThemePreference } from '@/types';
import { displayNameSchema } from '@/utils/validation';

function Divider() {
  const { palette } = useAppTheme();
  return <View className="my-4 h-px w-full" style={{ backgroundColor: palette.border }} />;
}

export default function SettingsScreen() {
  const t = useStrings();
  const { isDark, palette } = useAppTheme();
  const [exporting, setExporting] = useState(false);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [importing, setImporting] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const displayName = useSessionStore((state) => state.session.displayName);
  const setDisplayName = useSessionStore((state) => state.setDisplayName);
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const uid = useSessionStore((state) => state.session?.uid ?? '');
  const [nameDraft, setNameDraft] = useState(displayName);
  const theme = usePreferencesStore((state) => state.theme);
  const currency = usePreferencesStore((state) => state.currency);
  const language = usePreferencesStore((state) => state.language);
  const hideAmounts = usePreferencesStore((state) => state.hideAmounts);
  const setTheme = usePreferencesStore((state) => state.setTheme);
  const setHideAmounts = usePreferencesStore((state) => state.setHideAmounts);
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

  const saveName = async () => {
    if (savingName) return;
    const parsed = displayNameSchema.safeParse(nameDraft);
    if (!parsed.success) {
      Alert.alert(t.profile, parsed.error.issues[0]?.message ?? t.saveError);
      return;
    }
    setSavingName(true);
    try {
      await setDisplayName(parsed.data);
      setEditingName(false);
      Alert.alert(t.profile, t.saved);
    } catch (error) {
      Alert.alert(t.profile, friendlyError(error, t.saveError));
    } finally {
      setSavingName(false);
    }
  };

  const exportData = async () => {
    setExporting(true);
    try {
      await exportAllDataCsv(displayName, { theme, currency, language, hideAmounts });
      Alert.alert(t.exportCsv, t.exportSuccess);
    } catch (error) {
      Alert.alert(t.exportCsv, friendlyError(error, t.exportError));
    } finally {
      setExporting(false);
    }
  };

  const exportBackup = async () => {
    setExportingBackup(true);
    try {
      await exportFullBackup({
        displayName,
        preferences: { theme, currency, language, hideAmounts },
      });
      Alert.alert(t.fullBackup, t.backupExportSuccess);
    } catch (error) {
      Alert.alert(t.fullBackup, friendlyError(error, t.backupExportError));
    } finally {
      setExportingBackup(false);
    }
  };

  const applyBackup = async (backup: BackupFile) => {
    setRestoring(true);
    try {
      await replaceLocalData(backupToLocalData(backup));
      setTheme(backup.preferences.theme);
      setCurrency(backup.preferences.currency);
      setLanguage(backup.preferences.language);
      setHideAmounts(backup.preferences.hideAmounts);
      const restoredName = backup.profile.displayName.trim();
      if (restoredName) {
        await setDisplayName(restoredName);
        setNameDraft(restoredName);
      }
      Alert.alert(t.restoreBackup, t.restoreSuccess);
    } catch (error) {
      Alert.alert(t.restoreBackup, friendlyError(error, t.restoreError));
    } finally {
      setRestoring(false);
    }
  };

  const restoreBackup = async () => {
    setRestoring(true);
    try {
      const backup = await pickBackupFile();
      if (!backup) return;
      const summary = backupSummary(backup);
      Alert.alert(
        t.restoreBackup,
        `${t.restoreWarning}\n\n${t.restoreContents
          .replace('{lists}', String(summary.lists))
          .replace('{products}', String(summary.products))
          .replace('{purchases}', String(summary.purchases))
          .replace('{savings}', String(summary.savings))
          .replace('{dues}', String(summary.dues))}`,
        [
          { text: t.cancel, style: 'cancel' },
          {
            text: t.restoreAction,
            style: 'destructive',
            onPress: () => void applyBackup(backup),
          },
        ],
      );
    } catch (error) {
      Alert.alert(t.restoreBackup, friendlyError(error, t.restoreError));
    } finally {
      setRestoring(false);
    }
  };

  const importList = async () => {
    if (!householdId) return;
    setImporting(true);
    try {
      const listId = await importShoppingListFromFile(householdId, uid);
      if (!listId) return;
      Alert.alert(t.importList, t.importListSuccess);
      router.push({ pathname: '/list/[id]', params: { id: listId } });
    } catch (error) {
      Alert.alert(t.importList, friendlyError(error, t.importListError));
    } finally {
      setImporting(false);
    }
  };

  const themeOptions: { value: ThemePreference; label: string }[] = [
    { value: 'light', label: t.light },
    { value: 'dark', label: t.dark },
    { value: 'system', label: t.system },
  ];

  const initial = displayName.trim().slice(0, 1).toUpperCase() || '؟';

  return (
    <Screen testID="settings-screen">
      <ScreenHeader
        title={t.settings}
        subtitle={t.tagline}
        eyebrow={t.preferences}
        showMenu
      />

      <Card className="mb-4" tint={palette.primary}>
        <View className="flex-row items-center gap-3">
          <View
            className="h-14 w-14 items-center justify-center rounded-full"
            style={{ backgroundColor: `${palette.primary}1A` }}
          >
            <AppText variant="heading" style={{ color: palette.primary }}>
              {initial}
            </AppText>
          </View>
          <View className="min-w-0 flex-1">
            <AppText variant="caption" muted className="text-[11px]">
              {t.profile}
            </AppText>
            <AppText variant="heading" numberOfLines={1} testID="display-name">
              {displayName}
            </AppText>
            <AppText variant="caption" muted className="mt-0.5 text-[11px]">
              {t.profileHint}
            </AppText>
          </View>
          {editingName ? null : (
            <PrimaryButton
              label={t.edit}
              variant="secondary"
              size="sm"
              icon="pencil-outline"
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
              editable={!savingName}
              testID="display-name-input"
              autoFocus
            />
            <View className="flex-row gap-2">
              <View className="flex-1">
                <PrimaryButton
                  label={t.cancel}
                  variant="secondary"
                  onPress={cancelName}
                  disabled={savingName}
                  testID="cancel-name-button"
                />
              </View>
              <View className="flex-1">
                <PrimaryButton
                  label={t.save}
                  loading={savingName}
                  onPress={() => void saveName()}
                  testID="save-name-button"
                />
              </View>
            </View>
          </View>
        ) : null}
      </Card>

      <AppText variant="label" muted className="mb-2 ms-1">
        {t.preferences}
      </AppText>
      <Card className="mb-4" padded={false} tint={COLORS.indigo}>
        <View className="p-4">
          <View className="mb-2 flex-row items-center gap-2">
            <Ionicons name="contrast-outline" size={16} color={palette.primary} />
            <AppText variant="heading" className="text-[15px]">
              {t.theme}
            </AppText>
            <AppText variant="caption" muted className="ms-auto text-[11px]">
              {isDark ? t.dark : t.light}
            </AppText>
          </View>
          <SegmentedControl value={theme} options={themeOptions} onChange={setTheme} className="" />
        </View>
        <Divider />
        <View className="p-4 pt-0">
          <View className="mb-2 flex-row items-center gap-2">
            <Ionicons name="language-outline" size={16} color={palette.primary} />
            <AppText variant="heading" className="text-[15px]">
              {t.language}
            </AppText>
          </View>
          <SegmentedControl
            value={language}
            options={[
              { value: 'en' as Language, label: t.english },
              { value: 'ar' as Language, label: t.arabic },
            ]}
            onChange={(value: Language) => setLanguage(value)}
            className=""
            testID="language-picker"
          />
        </View>
        <Divider />
        <View className="p-4 pt-0">
          <View className="mb-2 flex-row items-center gap-2">
            <Ionicons name="cash-outline" size={16} color={palette.primary} />
            <AppText variant="heading" className="text-[15px]">
              {t.currency}
            </AppText>
          </View>
          <SegmentedControl
            value={currency}
            options={CURRENCIES.map((value) => ({ value, label: value }))}
            onChange={(value: CurrencyCode) => setCurrency(value)}
            className=""
          />
        </View>
      </Card>

      <AppText variant="label" muted className="mb-2 ms-1">
        {t.categories}
      </AppText>
      <Card className="mb-4" padded={false} tint={COLORS.amber}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.manageCategories}
          onPress={() => router.push('/settings/categories')}
          className="flex-row items-center gap-3 p-4 active:opacity-70"
          testID="manage-categories-button"
        >
          <View
            className="h-10 w-10 items-center justify-center rounded-xl"
            style={{ backgroundColor: `${palette.primary}16` }}
          >
            <Ionicons name="pricetags-outline" size={19} color={palette.primary} />
          </View>
          <View className="min-w-0 flex-1">
            <AppText variant="heading" className="text-[15px]">
              {t.manageCategories}
            </AppText>
            <AppText variant="caption" muted className="mt-0.5 text-[12px]">
              {t.manageCategoriesHint}
            </AppText>
          </View>
          <Ionicons name="chevron-forward" size={17} color={palette.textMuted} />
        </Pressable>
      </Card>

      <AppText variant="label" muted className="mb-2 ms-1">
        {t.dataSection}
      </AppText>
      <Card className="mb-4" tint={COLORS.teal}>
        <View className="mb-3 flex-row items-center gap-2">
          <Ionicons name="download-outline" size={16} color={COLORS.teal} />
          <AppText variant="heading" className="text-[15px]">
            {t.exportCsv}
          </AppText>
        </View>
        <AppText variant="caption" muted className="mb-3">
          {t.exportHint}
        </AppText>
        <PrimaryButton
          label={t.exportCsv}
          icon="share-outline"
          variant="secondary"
          loading={exporting}
          onPress={() => void exportData()}
          testID="export-csv-button"
        />
      </Card>

      <Card className="mb-4" tint={COLORS.blue}>
        <View className="mb-3 flex-row items-center gap-2">
          <Ionicons name="archive-outline" size={16} color={COLORS.blue} />
          <AppText variant="heading" className="text-[15px]">
            {t.fullBackup}
          </AppText>
        </View>
        <AppText variant="caption" muted className="mb-3">
          {t.fullBackupHint}
        </AppText>
        <PrimaryButton
          label={t.exportBackup}
          icon="cloud-download-outline"
          variant="secondary"
          loading={exportingBackup}
          onPress={() => void exportBackup()}
          testID="export-backup-button"
        />
        <View className="mt-2">
          <PrimaryButton
            label={t.restoreBackup}
            icon="cloud-upload-outline"
            variant="secondary"
            loading={restoring}
            onPress={() => void restoreBackup()}
            testID="import-backup-button"
          />
        </View>
      </Card>

      <Card className="mb-4" tint={COLORS.blue}>
        <View className="mb-3 flex-row items-center gap-2">
          <Ionicons name="cloud-upload-outline" size={16} color={COLORS.blue} />
          <AppText variant="heading" className="text-[15px]">
            {t.importList}
          </AppText>
        </View>
        <AppText variant="caption" muted className="mb-3">
          {t.importListHint}
        </AppText>
        <PrimaryButton
          label={t.importList}
          icon="document-attach-outline"
          variant="secondary"
          loading={importing}
          onPress={() => void importList()}
          testID="import-list-button"
        />
      </Card>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.aboutUs}
        onPress={() => router.push('/about')}
        className="mb-4 flex-row items-center gap-3 rounded-2xl border px-4 py-3.5 active:opacity-70"
        style={{ borderColor: palette.border, backgroundColor: palette.surface }}
        testID="about-settings-button"
      >
        <View
          className="h-10 w-10 items-center justify-center rounded-xl"
          style={{ backgroundColor: `${COLORS.rose}16` }}
        >
          <Ionicons name="information-circle-outline" size={19} color={COLORS.rose} />
        </View>
        <View className="min-w-0 flex-1">
          <AppText variant="heading" className="text-[15px]">
            {t.aboutUs}
          </AppText>
          <AppText variant="caption" muted className="mt-0.5 text-[12px]" numberOfLines={2}>
            {t.motherDedicationTitle}
          </AppText>
        </View>
        <Ionicons name="chevron-forward" size={17} color={palette.textMuted} />
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.privacy}
        onPress={() => router.push('/privacy')}
        className="mb-4 flex-row items-center gap-3 rounded-2xl border px-4 py-3.5 active:opacity-70"
        style={{ borderColor: palette.border, backgroundColor: palette.surface }}
        testID="privacy-settings-button"
      >
        <View
          className="h-10 w-10 items-center justify-center rounded-xl"
          style={{ backgroundColor: `${COLORS.emerald}16` }}
        >
          <Ionicons name="shield-checkmark-outline" size={19} color={COLORS.emerald} />
        </View>
        <View className="min-w-0 flex-1">
          <AppText variant="heading" className="text-[15px]">
            {t.privacy}
          </AppText>
          <AppText variant="caption" muted className="mt-0.5 text-[12px]" numberOfLines={2}>
            {t.privacyTitle}
          </AppText>
        </View>
        <Ionicons name="chevron-forward" size={17} color={palette.textMuted} />
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.contactUs}
        onPress={() => router.push('/contact')}
        className="mb-4 flex-row items-center gap-3 rounded-2xl border px-4 py-3.5 active:opacity-70"
        style={{ borderColor: palette.border, backgroundColor: palette.surface }}
        testID="contact-settings-button"
      >
        <View
          className="h-10 w-10 items-center justify-center rounded-xl"
          style={{ backgroundColor: `${COLORS.blue}16` }}
        >
          <Ionicons name="chatbubble-ellipses-outline" size={19} color={COLORS.blue} />
        </View>
        <View className="min-w-0 flex-1">
          <AppText variant="heading" className="text-[15px]">
            {t.contactUs}
          </AppText>
          <AppText variant="caption" muted className="mt-0.5 text-[12px]" numberOfLines={2}>
            {t.contactUsHint}
          </AppText>
        </View>
        <Ionicons name="chevron-forward" size={17} color={palette.textMuted} />
      </Pressable>
    </Screen>
  );
}
