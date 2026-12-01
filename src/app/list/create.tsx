import { useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useForm, useWatch } from 'react-hook-form';

import { AppText, BackToHomeButton, PrimaryButton, Screen, ScreenHeader, StatePanel, TextField } from '@/components/common';
import { createShoppingList } from '@/features/shopping-lists/repository';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import { listFormSchema, type ListFormInput, type ListFormValues } from '@/utils/validation';
import { useSessionStore } from '@/store/session';

export default function CreateListScreen() {
  const t = useStrings();
  const { palette } = useAppTheme();
  const session = useSessionStore((state) => state.session);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<ListFormInput, unknown, ListFormValues>({
    resolver: zodResolver(listFormSchema),
    defaultValues: { name: '', description: '', shoppingDate: '', status: 'active' },
  });
  const name = useWatch({ control: form.control, name: 'name' }) ?? '';
  const description = useWatch({ control: form.control, name: 'description' }) ?? '';
  const shoppingDate = useWatch({ control: form.control, name: 'shoppingDate' }) ?? '';
  const status = useWatch({ control: form.control, name: 'status' }) ?? 'active';

  const submit = async (values: ListFormValues) => {
    if (!session?.householdId || !session.uid) {
      setError(t.setupRequired);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const id = await createShoppingList(session.householdId, session.uid, values);
      router.replace({ pathname: '/list/[id]', params: { id } });
    } catch (cause) {
      setError(friendlyError(cause, t.saveError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen testID="create-list-screen">
      <BackToHomeButton />
      <ScreenHeader title={t.createList} subtitle={t.tagline} />

      <TextField
        label={t.listName}
        value={name}
        onChangeText={(value) => form.setValue('name', value)}
        onBlur={() => void form.trigger('name')}
        error={form.formState.errors.name?.message}
        testID="list-name-input"
      />
      <TextField
        label={t.listDescription}
        value={description}
        onChangeText={(value) => form.setValue('description', value)}
        onBlur={() => void form.trigger('description')}
        error={form.formState.errors.description?.message}
        testID="list-description-input"
      />
      <TextField
        label={t.shoppingDate}
        value={shoppingDate}
        onChangeText={(value) => form.setValue('shoppingDate', value)}
        onBlur={() => void form.trigger('shoppingDate')}
        error={form.formState.errors.shoppingDate?.message}
        placeholder="2026-12-01"
        keyboardType="numbers-and-punctuation"
        autoCapitalize="none"
        testID="shopping-date-input"
      />

      <AppText variant="caption" muted className="mb-2 mt-2">{t.status}</AppText>
      <View className="mb-6 flex-row gap-2" testID="list-status-picker">
        {(['draft', 'active'] as const).map((value) => {
          const selected = status === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="button"
              onPress={() => form.setValue('status', value)}
              className="rounded-full border px-4 py-2"
              style={{
                borderColor: selected ? palette.primary : palette.border,
                backgroundColor: selected ? `${palette.primary}1F` : palette.surface,
              }}
            >
              <AppText variant="caption" style={{ color: selected ? palette.primary : palette.text }}>
                {value === 'draft' ? t.draft : t.active}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {error ? <StatePanel kind="error" title={t.somethingWrong} message={error} className="mb-4" /> : null}

      <PrimaryButton
        label={t.save}
        loading={submitting}
        onPress={form.handleSubmit(submit)}
        testID="save-list-button"
      />
      <View className="mt-3">
        <PrimaryButton label={t.cancel} variant="secondary" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}
