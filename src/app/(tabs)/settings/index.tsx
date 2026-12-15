import { useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { ActivityIndicator, Switch, View } from 'react-native';
import { Alert } from '@/components/common/Alert';

import {
  AppText,
  Card,
  ChoiceSheet,
  ListRow,
  PasswordSheet,
  PrimaryButton,
  Screen,
  ScreenHeader,
  TextField,
  type SheetChoice,
} from '@/components/common';
import { useZakatStrings } from '@/features/zakat/useZakatStrings';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import { AppError, friendlyError } from '@/services/errors';
import { exportAllDataCsv } from '@/services/export/csv';
import { replaceLocalData } from '@/services/local/db';
import {
  exportEncryptedBackup,
  exportFullBackup,
  pickBackupFile,
} from '@/services/transfer/backup';
import { ensureReminderPermission } from '@/services/reminders';
import { getLockAvailability } from '@/services/security/appLock';
import { importShoppingListFromFile } from '@/services/transfer/listFiles';
import { backupSummary, backupToLocalData, type BackupFile } from '@/utils/backup';
import { COLORS } from '@/theme';
import { usePreferencesStore } from '@/store/preferences';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useSessionStore } from '@/store/session';
import { CURRENCIES, type CurrencyCode, type Language, type ThemePreference } from '@/types';
import { displayNameSchema } from '@/utils/validation';

type OpenSheet = 'theme' | 'language' | 'currency' | null;

export default function SettingsScreen() {
  const t = useStrings();
  const zt = useZakatStrings();
  const { palette } = useAppTheme();
  const [exporting, setExporting] = useState(false);
  const [passwordMode, setPasswordMode] = useState<'export' | 'restore' | null>(null);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [importing, setImporting] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [openSheet, setOpenSheet] = useState<OpenSheet>(null);
  const displayName = useSessionStore((state) => state.session.displayName);
  const setDisplayName = useSessionStore((state) => state.setDisplayName);
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const uid = useSessionStore((state) => state.session?.uid ?? '');
  const [nameDraft, setNameDraft] = useState(displayName);
  const theme = usePreferencesStore((state) => state.theme);
  const currency = usePreferencesStore((state) => state.currency);
  const language = usePreferencesStore((state) => state.language);
  const hideAmounts = usePreferencesStore((state) => state.hideAmounts);
  const liveRates = usePreferencesStore((state) => state.liveRates);
  const appLock = usePreferencesStore((state) => state.appLock);
  const setAppLock = usePreferencesStore((state) => state.setAppLock);
  const reminders = usePreferencesStore((state) => state.reminders);
  const setReminders = usePreferencesStore((state) => state.setReminders);
  const homeShowTrend = usePreferencesStore((state) => state.homeShowTrend);
  const homeShowCategory = usePreferencesStore((state) => state.homeShowCategory);
  const homeShowDues = usePreferencesStore((state) => state.homeShowDues);
  const homeShowSavings = usePreferencesStore((state) => state.homeShowSavings);
  const homeShowZakat = usePreferencesStore((state) => state.homeShowZakat);
  const setLiveRates = usePreferencesStore((state) => state.setLiveRates);
  const setHomeShowTrend = usePreferencesStore((state) => state.setHomeShowTrend);
  const setHomeShowCategory = usePreferencesStore((state) => state.setHomeShowCategory);
  const setHomeShowDues = usePreferencesStore((state) => state.setHomeShowDues);
  const setHomeShowSavings = usePreferencesStore((state) => state.setHomeShowSavings);
  const setHomeShowZakat = usePreferencesStore((state) => state.setHomeShowZakat);
  const setTheme = usePreferencesStore((state) => state.setTheme);
  const setHideAmounts = usePreferencesStore((state) => state.setHideAmounts);
  const setCurrency = usePreferencesStore((state) => state.setCurrency);
  const setLanguage = usePreferencesStore((state) => state.setLanguage);
  const { data: hasMoneyRecords } = useLocalQuery(
    'settings/money-records',
    (data) =>
      data.purchases.length +
        data.dues.length +
        data.savings.length +
        data.zakat.reduce(
          (total, state) =>
            total +
            state.assets.length +
            state.liabilities.length +
            state.cycles.length +
            state.payments.length,
          0,
        ) >
      0,
    ['purchases', 'dues', 'savings', 'zakat'],
  );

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
      Alert.alert(t.profile, friendlyError(error, t.saveError, t.errors));
    } finally {
      setSavingName(false);
    }
  };

  const exportData = async () => {
    setExporting(true);
    try {
      await exportAllDataCsv(displayName, {
        theme,
        currency,
        language,
        hideAmounts,
        liveRates,
        appLock,
        reminders,
        homeShowSavings,
        homeShowZakat,
        homeShowTrend,
        homeShowCategory,
        homeShowDues,
      });
      Alert.alert(t.exportCsv, t.exportSuccess);
    } catch (error) {
      Alert.alert(t.exportCsv, friendlyError(error, t.exportError, t.errors));
    } finally {
      setExporting(false);
    }
  };

  const exportBackup = async () => {
    setExportingBackup(true);
    try {
      await exportFullBackup({
        displayName,
        preferences: {
          theme,
          currency,
          language,
          hideAmounts,
          liveRates,
          appLock,
          reminders,
          homeShowSavings,
          homeShowZakat,
          homeShowTrend,
          homeShowCategory,
          homeShowDues,
        },
      });
      Alert.alert(t.fullBackup, t.backupExportSuccess);
    } catch (error) {
      Alert.alert(t.fullBackup, friendlyError(error, t.backupExportError, t.errors));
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
      setHomeShowSavings(backup.preferences.homeShowSavings);
      setHomeShowZakat(backup.preferences.homeShowZakat);
      setHomeShowTrend(backup.preferences.homeShowTrend);
      setHomeShowCategory(backup.preferences.homeShowCategory);
      setHomeShowDues(backup.preferences.homeShowDues);
      const restoredName = backup.profile.displayName.trim();
      if (restoredName) {
        await setDisplayName(restoredName);
        setNameDraft(restoredName);
      }
      Alert.alert(t.restoreBackup, t.restoreSuccess);
    } catch (error) {
      Alert.alert(t.restoreBackup, friendlyError(error, t.restoreError, t.errors));
    } finally {
      setRestoring(false);
    }
  };

  const exportEncrypted = async (password: string) => {
    setPasswordBusy(true);
    setPasswordError(null);
    try {
      await exportEncryptedBackup(
        {
          displayName,
          preferences: {
            theme,
            currency,
            language,
            hideAmounts,
            liveRates,
            appLock,
            reminders,
            homeShowSavings,
            homeShowZakat,
            homeShowTrend,
            homeShowCategory,
            homeShowDues,
          },
        },
        password,
      );
      setPasswordMode(null);
      Alert.alert(t.encryptedBackup, t.encryptedBackupDone);
    } catch (error) {
      setPasswordError(friendlyError(error, t.backupExportError, t.errors));
    } finally {
      setPasswordBusy(false);
    }
  };

  const unlockBackup = async (password: string) => {
    setPasswordBusy(true);
    setPasswordError(null);
    try {
      const backup = await pickBackupFile(password);
      setPasswordMode(null);
      if (backup) confirmRestore(backup);
    } catch (error) {
      setPasswordError(friendlyError(error, t.backupWrongPassword, t.errors));
    } finally {
      setPasswordBusy(false);
    }
  };

  const toggleLock = async () => {
    if (appLock) {
      setAppLock(false);
      return;
    }
    const support = await getLockAvailability();
    if (!support.hardware || !support.enrolled) {
      Alert.alert(t.appLock, t.appLockUnavailable);
      return;
    }
    setAppLock(true);
  };

  const toggleReminders = async () => {
    if (reminders) {
      setReminders(false);
      return;
    }
    const granted = await ensureReminderPermission();
    if (!granted) {
      Alert.alert(t.reminders, t.remindersBlocked);
      return;
    }
    setReminders(true);
  };

  const confirmRestore = (backup: BackupFile) => {
    const summary = backupSummary(backup);
    Alert.alert(
      t.restoreBackup,
      `${t.restoreWarning}\n\n${t.restoreContents
        .replace('{lists}', String(summary.lists))
        .replace('{products}', String(summary.products))
        .replace('{purchases}', String(summary.purchases))
        .replace('{savings}', String(summary.savings))
        .replace('{dues}', String(summary.dues))
        .replace('{zakat}', String(summary.zakat))}`,
      [
        { text: t.cancel, style: 'cancel' },
        { text: t.restoreAction, style: 'destructive', onPress: () => void applyBackup(backup) },
      ],
    );
  };

  const restoreBackup = async () => {
    setRestoring(true);
    try {
      const backup = await pickBackupFile();
      if (!backup) return;
      confirmRestore(backup);
    } catch (error) {
      // An encrypted file is not a failure: ask for its password instead.
      if (error instanceof AppError && error.code === 'backup/locked') {
        setPasswordError(null);
        setPasswordMode('restore');
        return;
      }
      Alert.alert(t.restoreBackup, friendlyError(error, t.restoreError, t.errors));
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
      Alert.alert(t.importList, friendlyError(error, t.importListError, t.errors));
    } finally {
      setImporting(false);
    }
  };

  const themeChoices: SheetChoice<ThemePreference>[] = [
    { value: 'light', label: t.light, icon: 'sunny-outline' },
    { value: 'dark', label: t.dark, icon: 'moon-outline' },
    { value: 'system', label: t.system, icon: 'phone-portrait-outline' },
  ];
  const languageChoices: SheetChoice<Language>[] = [
    { value: 'en', label: t.english, icon: 'language-outline' },
    { value: 'ar', label: t.arabic, icon: 'language-outline' },
  ];
  const currencyChoices: SheetChoice<CurrencyCode>[] = CURRENCIES.map((code) => ({
    value: code,
    label: code,
    icon: 'cash-outline',
  }));

  const themeLabel = theme === 'system' ? t.system : theme === 'dark' ? t.dark : t.light;
  const languageLabel = language === 'ar' ? t.arabic : t.english;
  const initial = displayName.trim().slice(0, 1).toUpperCase() || '؟';
  const version = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <Screen testID="settings-screen">
      <ScreenHeader
        title={t.settings}
        subtitle={t.settingsSubtitle}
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
        <ListRow
          icon="contrast-outline"
          tint={COLORS.indigo}
          title={t.theme}
          value={themeLabel}
          onPress={() => setOpenSheet('theme')}
          testID="theme-row"
        />
        <ListRow
          icon="language-outline"
          tint={COLORS.blue}
          title={t.language}
          value={languageLabel}
          onPress={() => setOpenSheet('language')}
          divided
          testID="language-picker"
        />
        <ListRow
          icon="cash-outline"
          tint={COLORS.emerald}
          title={t.currency}
          value={currency}
          onPress={() => {
            // Switching currency relabels every stored amount; it is only safe
            // while there is no money history to relabel.
            if (hasMoneyRecords) {
              Alert.alert(t.currencyLockedTitle, t.currencyLockedBody);
              return;
            }
            setOpenSheet('currency');
          }}
          divided
          testID="currency-row"
        />
        <ListRow
          icon={liveRates ? 'cloud-done-outline' : 'cloud-offline-outline'}
          tint={COLORS.teal}
          title={t.liveRates}
          subtitle={t.liveRatesSetting}
          onPress={() => setLiveRates(!liveRates)}
          showChevron={false}
          divided
          right={
            <Switch
              value={liveRates}
              onValueChange={setLiveRates}
              trackColor={{ false: palette.border, true: `${palette.primary}88` }}
              thumbColor={liveRates ? palette.primary : palette.surface}
              accessibilityLabel={liveRates ? t.liveRatesOn : t.liveRatesOff}
            />
          }
          testID="live-rates-row"
        />
        <ListRow
          icon={appLock ? 'lock-closed-outline' : 'lock-open-outline'}
          tint={COLORS.violet}
          title={t.appLock}
          subtitle={t.appLockHint}
          onPress={() => void toggleLock()}
          showChevron={false}
          divided
          right={
            <Switch
              value={appLock}
              onValueChange={() => void toggleLock()}
              trackColor={{ false: palette.border, true: `${palette.primary}88` }}
              thumbColor={appLock ? palette.primary : palette.surface}
              accessibilityLabel={t.appLock}
            />
          }
          testID="app-lock-row"
        />
        <ListRow
          icon={reminders ? 'notifications' : 'notifications-off-outline'}
          tint={COLORS.skyBlue}
          title={t.reminders}
          subtitle={reminders ? t.remindersOn : t.remindersHint}
          onPress={() => void toggleReminders()}
          showChevron={false}
          right={
            <Switch
              value={reminders}
              onValueChange={() => void toggleReminders()}
              trackColor={{ false: palette.border, true: `${palette.primary}88` }}
              thumbColor={reminders ? palette.primary : palette.surface}
              accessibilityLabel={t.reminders}
            />
          }
          testID="reminders-row"
        />
        <ListRow
          icon={hideAmounts ? 'eye-off-outline' : 'eye-outline'}
          tint={COLORS.amber}
          title={t.hideAmounts}
          subtitle={hideAmounts ? t.amountsHidden : t.amountsVisible}
          onPress={() => setHideAmounts(!hideAmounts)}
          showChevron={false}
          divided
          right={
            <Switch
              value={hideAmounts}
              onValueChange={setHideAmounts}
              trackColor={{ false: palette.border, true: `${palette.primary}88` }}
              thumbColor={hideAmounts ? palette.primary : palette.surface}
              accessibilityLabel={hideAmounts ? t.showAmounts : t.hideAmounts}
            />
          }
          testID="hide-amounts-row"
        />
      </Card>

      <AppText variant="label" muted className="mb-2 ms-1">
        {t.homeSection}
      </AppText>
      <Card className="mb-4" padded={false} tint={COLORS.teal}>
        <ListRow
          icon="wallet-outline"
          tint={COLORS.golden}
          title={t.homeSavingsCard}
          subtitle={t.homeSavingsCardHint}
          onPress={() => setHomeShowSavings(!homeShowSavings)}
          showChevron={false}
          right={
            <Switch
              value={homeShowSavings}
              onValueChange={setHomeShowSavings}
              trackColor={{ false: palette.border, true: `${palette.primary}88` }}
              thumbColor={homeShowSavings ? palette.primary : palette.surface}
              accessibilityLabel={t.homeSavingsCard}
              testID="home-savings-toggle"
            />
          }
          testID="home-savings-row"
        />
        <ListRow
          icon="moon-outline"
          tint={COLORS.violet}
          title={t.homeZakatCard}
          subtitle={t.homeZakatCardHint}
          onPress={() => setHomeShowZakat(!homeShowZakat)}
          showChevron={false}
          divided
          right={
            <Switch
              value={homeShowZakat}
              onValueChange={setHomeShowZakat}
              trackColor={{ false: palette.border, true: `${palette.primary}88` }}
              thumbColor={homeShowZakat ? palette.primary : palette.surface}
              accessibilityLabel={t.homeZakatCard}
              testID="home-zakat-toggle"
            />
          }
          testID="home-zakat-row"
        />
        <ListRow
          icon="trending-up-outline"
          tint={COLORS.indigo}
          title={t.homeTrend}
          subtitle={t.homeTrendHint}
          onPress={() => setHomeShowTrend(!homeShowTrend)}
          showChevron={false}
          divided
          right={
            <Switch
              value={homeShowTrend}
              onValueChange={setHomeShowTrend}
              trackColor={{ false: palette.border, true: `${palette.primary}88` }}
              thumbColor={homeShowTrend ? palette.primary : palette.surface}
              accessibilityLabel={t.homeTrend}
              testID="home-trend-toggle"
            />
          }
          testID="home-trend-row"
        />
        <ListRow
          icon="pie-chart-outline"
          tint={COLORS.emerald}
          title={t.homeCategory}
          subtitle={t.homeCategoryHint}
          onPress={() => setHomeShowCategory(!homeShowCategory)}
          showChevron={false}
          divided
          right={
            <Switch
              value={homeShowCategory}
              onValueChange={setHomeShowCategory}
              trackColor={{ false: palette.border, true: `${palette.primary}88` }}
              thumbColor={homeShowCategory ? palette.primary : palette.surface}
              accessibilityLabel={t.homeCategory}
              testID="home-category-toggle"
            />
          }
          testID="home-category-row"
        />
        <ListRow
          icon="calendar-outline"
          tint={COLORS.amber}
          title={t.homeDues}
          subtitle={t.homeDuesHint}
          onPress={() => setHomeShowDues(!homeShowDues)}
          showChevron={false}
          divided
          right={
            <Switch
              value={homeShowDues}
              onValueChange={setHomeShowDues}
              trackColor={{ false: palette.border, true: `${palette.primary}88` }}
              thumbColor={homeShowDues ? palette.primary : palette.surface}
              accessibilityLabel={t.homeDues}
              testID="home-dues-toggle"
            />
          }
          testID="home-dues-row"
        />
      </Card>

      <AppText variant="label" muted className="mb-2 ms-1">
        {t.categories}
      </AppText>
      <Card className="mb-4" padded={false} tint={COLORS.amber}>
        <ListRow
          icon="pricetags-outline"
          tint={COLORS.amber}
          title={t.manageCategories}
          subtitle={t.manageCategoriesHint}
          onPress={() => router.push('/settings/categories')}
          testID="manage-categories-button"
        />
        <ListRow
          icon="pie-chart-outline"
          tint={COLORS.amber}
          title={t.budgets}
          subtitle={t.budgetsHint}
          onPress={() => router.push('/settings/budgets')}
          divided
          testID="manage-budgets-button"
        />
        <ListRow
          icon="repeat-outline"
          tint={COLORS.amber}
          title={t.templates}
          subtitle={t.templatesHint}
          onPress={() => router.push('/list/templates')}
          divided
          testID="manage-templates-button"
        />
      </Card>

      <AppText variant="label" muted className="mb-2 ms-1">
        {zt.zakat}
      </AppText>
      <Card className="mb-4" padded={false} tint={COLORS.violet}>
        <ListRow
          icon="options-outline"
          tint={COLORS.violet}
          title={zt.settings}
          subtitle={zt.settingsSubtitle}
          onPress={() => router.push('/(tabs)/zakat/settings')}
          testID="settings-zakat-row"
        />
      </Card>

      <AppText variant="label" muted className="mb-2 ms-1">
        {t.dataSection}
      </AppText>
      <Card className="mb-4" padded={false} tint={COLORS.teal}>
        <ListRow
          icon="download-outline"
          tint={COLORS.teal}
          title={t.exportCsv}
          subtitle={t.exportHint}
          onPress={exporting ? undefined : () => void exportData()}
          right={
            exporting ? <ActivityIndicator size="small" color={COLORS.teal} /> : undefined
          }
          testID="export-csv-button"
        />
        <ListRow
          icon="cloud-download-outline"
          tint={COLORS.blue}
          title={t.exportBackup}
          subtitle={t.fullBackupHint}
          onPress={exportingBackup ? undefined : () => void exportBackup()}
          right={
            exportingBackup ? (
              <ActivityIndicator size="small" color={COLORS.blue} />
            ) : undefined
          }
          divided
          testID="export-backup-button"
        />
        <ListRow
          icon="lock-closed-outline"
          tint={COLORS.violet}
          title={t.encryptedBackup}
          subtitle={t.encryptedBackupHint}
          onPress={() => {
            setPasswordError(null);
            setPasswordMode('export');
          }}
          divided
          testID="export-encrypted-backup-button"
        />
        <ListRow
          icon="cloud-outline"
          tint={COLORS.indigo}
          title={t.autoBackup}
          subtitle={t.autoBackupHint}
          onPress={() => router.push('/settings/backup')}
          divided
          testID="drive-backup-button"
        />
        <ListRow
          icon="cloud-upload-outline"
          tint={COLORS.amber}
          title={t.restoreBackup}
          subtitle={t.restoreWarning}
          onPress={restoring ? undefined : () => void restoreBackup()}
          right={restoring ? <ActivityIndicator size="small" color={COLORS.amber} /> : undefined}
          divided
          testID="import-backup-button"
        />
        <ListRow
          icon="document-attach-outline"
          tint={COLORS.violet}
          title={t.importList}
          subtitle={t.importListHint}
          onPress={importing ? undefined : () => void importList()}
          right={importing ? <ActivityIndicator size="small" color={COLORS.violet} /> : undefined}
          divided
          testID="import-list-button"
        />
      </Card>

      <AppText variant="label" muted className="mb-2 ms-1">
        {t.aboutGroup}
      </AppText>
      <Card className="mb-6" padded={false}>
        <ListRow
          icon="bug-outline"
          tint={COLORS.amber}
          title={t.diagnostics}
          subtitle={t.diagnosticsHint}
          onPress={() => router.push('/settings/diagnostics')}
          divided
          testID="diagnostics-button"
        />
        <ListRow
          icon="information-circle-outline"
          tint={COLORS.rose}
          title={t.aboutUs}
          subtitle={t.motherDedicationTitle}
          onPress={() => router.push('/about')}
          testID="about-settings-button"
        />
        <ListRow
          icon="shield-checkmark-outline"
          tint={COLORS.emerald}
          title={t.privacy}
          subtitle={t.privacyTitle}
          onPress={() => router.push('/privacy')}
          divided
          testID="privacy-settings-button"
        />
        <ListRow
          icon="chatbubble-ellipses-outline"
          tint={COLORS.blue}
          title={t.contactUs}
          subtitle={t.contactUsHint}
          onPress={() => router.push('/contact')}
          divided
          testID="contact-settings-button"
        />
      </Card>

      <View className="mb-4 items-center gap-1">
        <Ionicons name="leaf-outline" size={15} color={palette.textMuted} />
        <AppText variant="caption" muted className="text-[11px]">
          {`${t.appVersion} ${version}`}
        </AppText>
      </View>

      <ChoiceSheet
        visible={openSheet === 'theme'}
        title={t.theme}
        choices={themeChoices}
        value={theme}
        onSelect={setTheme}
        onClose={() => setOpenSheet(null)}
      />
      <ChoiceSheet
        visible={openSheet === 'language'}
        title={t.language}
        choices={languageChoices}
        value={language}
        onSelect={setLanguage}
        onClose={() => setOpenSheet(null)}
      />
      <ChoiceSheet
        visible={openSheet === 'currency'}
        title={t.currency}
        choices={currencyChoices}
        value={currency}
        onSelect={setCurrency}
        onClose={() => setOpenSheet(null)}
      />
    
      <PasswordSheet
        key={passwordMode ?? 'closed'}
        visible={passwordMode !== null}
        mode={passwordMode === 'restore' ? 'unlock' : 'create'}
        title={t.backupPasswordTitle}
        hint={passwordMode === 'restore' ? t.backupPasswordUnlockHint : t.backupPasswordHint}
        confirmLabel={
          passwordMode === 'restore' ? t.backupPasswordUnlock : t.backupPasswordAction
        }
        busy={passwordBusy}
        error={passwordError}
        onCancel={() => setPasswordMode(null)}
        onConfirm={(password: string) =>
          passwordMode === 'restore' ? void unlockBackup(password) : void exportEncrypted(password)
        }
      />
</Screen>
  );
}
