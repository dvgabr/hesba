import { useCallback, useMemo, useState } from 'react';

import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Alert } from '@/components/common/Alert';

import {
  AppText,
  BackToHomeButton,
  Card,
  IconButton,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SegmentedControl,
  SkeletonList,
  StatePanel,
} from '@/components/common';
import {
  createListFromTemplate,
  deleteTemplate,
  setTemplateRepeat,
} from '@/features/shopping-lists/repository';
import { useTemplates } from '@/features/shopping-lists/useTemplates';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import { useSessionStore } from '@/store/session';
import type { ShoppingList, TemplateRepeat } from '@/types';
import { formatDate, localIsoDate } from '@/utils/dates';

export default function TemplatesScreen() {
  const t = useStrings();
  const { palette } = useAppTheme();
  const uid = useSessionStore((state) => state.session?.uid ?? '');
  const { templates, loading } = useTemplates();
  const [busyId, setBusyId] = useState<string | null>(null);

  const repeatOptions = useMemo(
    () => [
      { value: 'manual' as TemplateRepeat, label: t.repeatManual },
      { value: 'weekly' as TemplateRepeat, label: t.repeatWeekly },
      { value: 'monthly' as TemplateRepeat, label: t.repeatMonthly },
    ],
    [t.repeatManual, t.repeatMonthly, t.repeatWeekly],
  );

  const makeList = useCallback(
    async (template: ShoppingList) => {
      setBusyId(template.id);
      try {
        const listId = await createListFromTemplate(template.id, uid);
        router.push({ pathname: '/list/[id]', params: { id: listId } });
      } catch (error) {
        Alert.alert(t.templates, friendlyError(error, t.somethingWrong, t.errors));
      } finally {
        setBusyId(null);
      }
    },
    [t, uid],
  );

  const changeRepeat = useCallback(
    async (template: ShoppingList, repeat: TemplateRepeat) => {
      try {
        await setTemplateRepeat(template.id, repeat);
      } catch (error) {
        Alert.alert(t.templates, friendlyError(error, t.somethingWrong, t.errors));
      }
    },
    [t],
  );

  const remove = useCallback(
    async (template: ShoppingList) => {
      try {
        await deleteTemplate(template.id);
        Alert.alert(t.templates, t.templateDeleted);
      } catch (error) {
        Alert.alert(t.templates, friendlyError(error, t.somethingWrong, t.errors));
      }
    },
    [t],
  );

  const confirmDelete = useCallback(
    (template: ShoppingList) => {
      Alert.alert(t.deleteTemplate, t.confirmDeleteTemplate, [
        { text: t.cancel, style: 'cancel' },
        { text: t.deleteTemplate, style: 'destructive', onPress: () => void remove(template) },
      ]);
    },
    [remove, t],
  );

  const today = localIsoDate(new Date());

  return (
    <Screen>
      <BackToHomeButton />
      <ScreenHeader title={t.templates} subtitle={t.templatesHint} eyebrow={t.shoppingLists} />

      {loading ? (
        <SkeletonList count={3} />
      ) : templates.length === 0 ? (
        <StatePanel title={t.noTemplates} message={t.noTemplatesHint} />
      ) : (
        <Card padded={false}>
          {templates.map((template, index) => {
            const due = template.templateNextDate !== undefined && template.templateNextDate <= today;
            return (
              <View
                key={template.id}
                className="px-4 py-4"
                style={
                  index > 0
                    ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.border }
                    : undefined
                }
                testID={`template-row-${template.id}`}
              >
                <View className="flex-row items-center gap-3">
                  <View className="min-w-0 flex-1">
                    <AppText variant="body" className="font-medium" numberOfLines={1}>
                      {template.name}
                    </AppText>
                    <AppText variant="caption" muted className="text-[12px]">
                      {template.templateItems?.length ?? 0} ·{' '}
                      {template.templateNextDate
                        ? `${t.templateNext} ${formatDate(
                            new Date(`${template.templateNextDate}T00:00:00`).getTime(),
                          )}`
                        : t.repeatManual}
                    </AppText>
                  </View>
                  <IconButton
                    icon="trash-outline"
                    label={`${t.deleteTemplate} ${template.name}`}
                    tone="danger"
                    size="sm"
                    onPress={() => confirmDelete(template)}
                    testID={`delete-template-${template.id}`}
                  />
                </View>

                <View className="mt-3">
                  <SegmentedControl
                    value={(template.templateRepeat ?? 'manual') as TemplateRepeat}
                    options={repeatOptions}
                    onChange={(repeat) => void changeRepeat(template, repeat)}
                    size="sm"
                    className="mb-0"
                    testID={`template-repeat-${template.id}`}
                  />
                </View>

                <View className="mt-3">
                  <PrimaryButton
                    label={t.createFromTemplate}
                    icon="add"
                    loading={busyId === template.id}
                    onPress={() => void makeList(template)}
                    testID={`template-create-${template.id}`}
                  />
                </View>
                {due ? (
                  <AppText variant="caption" className="mt-2" style={{ color: palette.primary }}>
                    {t.templateDueNow}
                  </AppText>
                ) : null}
              </View>
            );
          })}
        </Card>
      )}
    </Screen>
  );
}
