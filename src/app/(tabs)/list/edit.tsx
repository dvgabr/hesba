import { useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useForm, useWatch } from 'react-hook-form';

import { AppText, BackToHomeButton, PrimaryButton, Screen, StatePanel, TextField } from '@/components/common';
import { useListDetails } from '@/features/shopping-lists/useListDetails';
import { updateShoppingList } from '@/features/shopping-lists/repository';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import { listFormSchema, type ListFormInput, type ListFormValues } from '@/utils/validation';
import { paramValue } from '@/utils/params';
import { useSessionStore } from '@/store/session';
import type { ShoppingList } from '@/types';

function EditForm({ list, householdId, uid }: { list: ShoppingList; householdId: string; uid: string }) {
  const t = useStrings();
  const { palette } = useAppTheme();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<ListFormInput, unknown, ListFormValues>({
    resolver: zodResolver(listFormSchema),
    defaultValues: {
      name: list.name,
      description: list.description ?? '',
      shoppingDate: list.shoppingDate ?? '',
      status: list.status === 'draft' ? 'draft' : 'active',
    },
  });
  const name = useWatch({ control: form.control, name: 'name' }) ?? '';
  const description = useWatch({ control: form.control, name: 'description' }) ?? '';
  const shoppingDate = useWatch({ control: form.control, name: 'shoppingDate' }) ?? '';
  const status = useWatch({ control: form.control, name: 'status' }) ?? 'active';

  const submit = async (values: ListFormValues) => {
    setSubmitting(true);
    setError(null);
    try {
      await updateShoppingList(householdId, list.id, uid, values);
      router.replace({ pathname: '/list/[id]', params: { id: list.id } });
    } catch (cause) {
      setError(friendlyError(cause, t.saveError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen testID="edit-list-screen">
      <BackToHomeButton />
      <AppText variant="title" className="mb-6">{t.edit} · {list.name}</AppText>
      <TextField
        label={t.listName}
        value={name}
        onChangeText={(value) => form.setValue('name', value)}
        onBlur={() => void form.trigger('name')}
        error={form.formState.errors.name?.message}
      />
      <TextField
        label={t.listDescription}
        value={description}
        onChangeText={(value) => form.setValue('description', value)}
        onBlur={() => void form.trigger('description')}
        error={form.formState.errors.description?.message}
      />
      <TextField
        label={t.shoppingDate}
        value={shoppingDate}
        onChangeText={(value) => form.setValue('shoppingDate', value)}
        onBlur={() => void form.trigger('shoppingDate')}
        error={form.formState.errors.shoppingDate?.message}
        placeholder="2026-12-01"
        autoCapitalize="none"
      />
      <AppText variant="caption" muted className="mb-2 mt-2">{t.status}</AppText>
      <View className="mb-6 flex-row gap-2">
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
      <PrimaryButton label={t.save} loading={submitting} onPress={form.handleSubmit(submit)} testID="save-list-button" />
      <View className="mt-3">
        <PrimaryButton label={t.cancel} variant="secondary" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}

export default function EditListScreen() {
  const t = useStrings();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = paramValue(params.id);
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const uid = useSessionStore((state) => state.session?.uid ?? '');
  const { list, loading, error } = useListDetails(householdId, id);

  if (!id || !householdId) {
    return <Screen><BackToHomeButton /><StatePanel kind="error" title={t.somethingWrong} message={t.setupRequired} /></Screen>;
  }
  if (loading) return <Screen><BackToHomeButton /><StatePanel kind="loading" title={t.loading} /></Screen>;
  if (error || !list) return <Screen><BackToHomeButton /><StatePanel kind="error" title={t.somethingWrong} message={error ?? t.somethingWrong} /></Screen>;
  if (list.status === 'completed' || list.status === 'archived') {
    return <Screen><BackToHomeButton /><StatePanel kind="empty" title={list.name} message={t.listLocked} /></Screen>;
  }

  return <EditForm key={list.id} list={list} householdId={householdId} uid={uid} />;
}
