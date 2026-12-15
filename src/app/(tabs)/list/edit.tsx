import { useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useForm, useWatch } from 'react-hook-form';

import {
  AppText,
  BackToHomeButton,
  Card,
  DatePicker,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SegmentedControl,
  StatePanel,
  TextField,
} from '@/components/common';
import { useListDetails } from '@/features/shopping-lists/useListDetails';
import { updateShoppingList } from '@/features/shopping-lists/repository';
import { useStrings } from '@/hooks/useStrings';
import { useFieldError } from '@/hooks/useFieldError';
import { friendlyError } from '@/services/errors';
import { listFormSchema, type ListFormInput, type ListFormValues } from '@/utils/validation';
import { goBackTo } from '@/utils/navigation';
import { paramValue } from '@/utils/params';
import { useSessionStore } from '@/store/session';
import type { ShoppingList } from '@/types';

function EditForm({ list, householdId, uid }: { list: ShoppingList; householdId: string; uid: string }) {
  const t = useStrings();
  const fieldError = useFieldError();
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
      goBackTo({ pathname: '/list/[id]', params: { id: list.id } });
    } catch (cause) {
      setError(friendlyError(cause, t.saveError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen
      testID="edit-list-screen"
      footer={
        <View className="flex-row gap-2">
          <View className="flex-1">
            <PrimaryButton
              label={t.cancel}
              variant="secondary"
              onPress={() => goBackTo({ pathname: '/list/[id]', params: { id: list.id } })}
            />
          </View>
          <View className="flex-1">
            <PrimaryButton
              label={t.save}
              icon="checkmark"
              loading={submitting}
              onPress={form.handleSubmit(submit)}
              testID="save-list-button"
            />
          </View>
        </View>
      }
    >
      <BackToHomeButton />
      <ScreenHeader title={t.edit} subtitle={list.name} eyebrow={t.shoppingLists} />

      <Card className="mb-4">
        <TextField
          label={t.listName}
          value={name}
          onChangeText={(value) => form.setValue('name', value)}
          onBlur={() => void form.trigger('name')}
          error={fieldError(form.formState.errors.name?.message)}
        />
        <TextField
          label={t.listDescription}
          value={description}
          onChangeText={(value) => form.setValue('description', value)}
          onBlur={() => void form.trigger('description')}
          error={fieldError(form.formState.errors.description?.message)}
          multiline
        />
        <DatePicker
          label={t.shoppingDate}
          value={shoppingDate}
          onChange={(value) => {
            form.setValue('shoppingDate', value);
            void form.trigger('shoppingDate');
          }}
          error={fieldError(form.formState.errors.shoppingDate?.message)}
          containerClassName="mb-0"
          testID="shopping-date-input"
        />
      </Card>

      <Card className="mb-5">
        <AppText variant="caption" className="mb-2 font-medium">
          {t.status}
        </AppText>
        <SegmentedControl
          value={status}
          options={[
            { value: 'active', label: t.active },
            { value: 'draft', label: t.draft },
          ]}
          onChange={(value) => form.setValue('status', value)}
          scrollable={false}
          className=""
        />
      </Card>

      {error ? (
        <StatePanel kind="error" title={t.somethingWrong} message={error} className="mb-4" />
      ) : null}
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
    return (
      <Screen>
        <BackToHomeButton />
        <StatePanel kind="error" title={t.somethingWrong} message={t.setupRequired} />
      </Screen>
    );
  }
  if (loading) {
    return (
      <Screen>
        <BackToHomeButton />
        <StatePanel kind="loading" title={t.loading} />
      </Screen>
    );
  }
  if (error || !list) {
    return (
      <Screen>
        <BackToHomeButton />
        <StatePanel kind="error" title={t.somethingWrong} message={error ?? t.somethingWrong} />
      </Screen>
    );
  }
  if (list.status === 'completed' || list.status === 'archived') {
    return (
      <Screen>
        <BackToHomeButton />
        <StatePanel kind="empty" title={list.name} message={t.listLocked} />
      </Screen>
    );
  }

  return <EditForm key={list.id} list={list} householdId={householdId} uid={uid} />;
}
