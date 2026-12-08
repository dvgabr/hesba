import { useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { View } from 'react-native';
import { useForm, useWatch } from 'react-hook-form';

import {
  AppText,
  BackToHomeButton,
  Card,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SegmentedControl,
  StatePanel,
  TextField,
} from '@/components/common';
import { createShoppingList } from '@/features/shopping-lists/repository';
import { useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import { listFormSchema, type ListFormInput, type ListFormValues } from '@/utils/validation';
import { goBackTo } from '@/utils/navigation';
import { useSessionStore } from '@/store/session';

export default function CreateListScreen() {
  const t = useStrings();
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
    <Screen
      testID="create-list-screen"
      footer={
        <View className="flex-row gap-2">
          <View className="flex-1">
            <PrimaryButton
              label={t.cancel}
              variant="secondary"
              onPress={() => goBackTo('/(tabs)/list')}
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
      <ScreenHeader title={t.createList} subtitle={t.tagline} eyebrow={t.shoppingLists} />

      <Card className="mb-4">
        <TextField
          label={t.listName}
          value={name}
          onChangeText={(value) => form.setValue('name', value)}
          onBlur={() => void form.trigger('name')}
          error={form.formState.errors.name?.message}
          icon="cart-outline"
          autoFocus
          returnKeyType="next"
          testID="list-name-input"
        />
        <TextField
          label={t.listDescription}
          value={description}
          onChangeText={(value) => form.setValue('description', value)}
          onBlur={() => void form.trigger('description')}
          error={form.formState.errors.description?.message}
          multiline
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
          direction="ltr"
          icon="calendar-outline"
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
          testID="list-status-picker"
        />
      </Card>

      {error ? (
        <StatePanel kind="error" title={t.somethingWrong} message={error} className="mb-4" />
      ) : null}

    </Screen>
  );
}
