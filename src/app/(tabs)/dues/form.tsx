import { useEffect, useMemo, useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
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
import { createDue, updateDue, type DueInput } from '@/features/dues/repository';
import { useDues } from '@/features/dues/useDues';
import { useStrings } from '@/hooks/useStrings';
import { useFieldError } from '@/hooks/useFieldError';
import { friendlyError } from '@/services/errors';
import { COLORS } from '@/theme';
import type { Due, DueCategory, DueType } from '@/types';
import { fromMinor } from '@/utils/money';
import { dueDetailHref, goBackTo } from '@/utils/navigation';
import { paramValue } from '@/utils/params';
import {
  dueFormSchema,
  type DueFormInput,
  type DueFormValues,
} from '@/utils/validation';
import { usePreferencesStore } from '@/store/preferences';
import { useSessionStore } from '@/store/session';

function toFormValues(due: Due | undefined): DueFormInput {
  return {
    type: due?.type ?? 'payable',
    person: due?.person ?? '',
    amount: due ? fromMinor(due.amountMinor).toFixed(2) : '',
    description: due?.description ?? '',
    dueDate: due?.dueDate ?? '',
    category: due?.category ?? 'debt',
    notes: due?.notes ?? '',
  };
}

export default function DueFormScreen() {
  const t = useStrings();
  const fieldError = useFieldError();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = paramValue(params.id);
  const currency = usePreferencesStore((state) => state.currency);
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const uid = useSessionStore((state) => state.session?.uid ?? '');
  const { dues, loading } = useDues(householdId);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const due = useMemo(() => (id ? dues.find((row) => row.id === id) : undefined), [dues, id]);

  const form = useForm<DueFormInput, unknown, DueFormValues>({
    resolver: zodResolver(dueFormSchema),
    defaultValues: toFormValues(due),
  });

  useEffect(() => {
    if (due) form.reset(toFormValues(due));
  }, [due, form]);

  const type = useWatch({ control: form.control, name: 'type' }) ?? 'payable';
  const person = useWatch({ control: form.control, name: 'person' }) ?? '';
  const amount = useWatch({ control: form.control, name: 'amount' }) ?? '';
  const description = useWatch({ control: form.control, name: 'description' }) ?? '';
  const dueDate = useWatch({ control: form.control, name: 'dueDate' }) ?? '';
  const category = useWatch({ control: form.control, name: 'category' }) ?? 'debt';
  const notes = useWatch({ control: form.control, name: 'notes' }) ?? '';

  const submit = async (values: DueFormValues) => {
    if (!uid) {
      setError(t.setupRequired);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const input: DueInput = {
        type: values.type,
        person: values.person,
        amountMinor: values.amount,
        description: values.description,
        dueDate: values.dueDate,
        category: values.category,
        notes: values.notes,
      };
      if (id) {
        await updateDue(uid, id, input);
        goBackTo(dueDetailHref(id));
      } else {
        const dueId = await createDue(uid, input);
        router.replace(dueDetailHref(dueId));
      }
    } catch (cause) {
      setError(friendlyError(cause, t.saveError));
    } finally {
      setSubmitting(false);
    }
  };

  const missing = Boolean(id) && !loading && !due;
  const typeOptions: { value: DueType; label: string; color: string }[] = [
    { value: 'payable', label: t.payable, color: COLORS.red },
    { value: 'receivable', label: t.receivable, color: COLORS.emerald },
  ];
  const categoryOptions: { value: DueCategory; label: string; color: string }[] = [
    { value: 'debt', label: t.dueCategoryDebt, color: COLORS.blue },
    { value: 'installment', label: t.dueCategoryInstallment, color: COLORS.amber },
    { value: 'other', label: t.dueCategoryOther, color: COLORS.blueGray },
  ];

  return (
    <Screen
      testID="due-form-screen"
      footer={
        missing ? undefined : (
          <View className="flex-row gap-2">
            <View className="flex-1">
              <PrimaryButton
                label={t.cancel}
                variant="secondary"
                onPress={() => (id ? goBackTo(dueDetailHref(id)) : goBackTo('/(tabs)/dues'))}
                testID="cancel-due-button"
              />
            </View>
            <View className="flex-1">
              <PrimaryButton
                label={t.save}
                icon="checkmark"
                loading={submitting}
                onPress={form.handleSubmit(submit)}
                testID="save-due-button"
              />
            </View>
          </View>
        )
      }
    >
      <BackToHomeButton returnTo="/(tabs)/dues" />
      <ScreenHeader
        title={id ? t.editDue : t.addDue}
        subtitle={id ? due?.person : t.duesSubtitle}
        eyebrow={t.dues}
      />

      {missing ? (
        <StatePanel kind="error" title={t.somethingWrong} message={t.noDues} />
      ) : (
        <>
          <Card className="mb-4">
            <AppText variant="caption" className="mb-2 font-medium">
              {t.dueType}
            </AppText>
            <SegmentedControl
              value={type}
              options={typeOptions}
              onChange={(value: DueType) => form.setValue('type', value)}
              className="mb-4"
              scrollable={false}
              testID="due-type-picker"
            />

            <TextField
              label={t.duePerson}
              value={person}
              onChangeText={(value) => form.setValue('person', value)}
              onBlur={() => void form.trigger('person')}
              error={fieldError(form.formState.errors.person?.message)}
              hint={t.duePersonHint}
              icon="person-outline"
              autoFocus={!id}
              testID="due-person-input"
            />

            <TextField
              label={t.dueAmount}
              value={amount}
              onChangeText={(value) => form.setValue('amount', value)}
              onBlur={() => void form.trigger('amount')}
              error={fieldError(form.formState.errors.amount?.message)}
              keyboardType="decimal-pad"
              direction="ltr"
              icon="cash-outline"
              rightAccessory={
                <AppText variant="caption" muted>
                  {currency}
                </AppText>
              }
              testID="due-amount-input"
            />

            <TextField
              label={`${t.dueDescription} (${t.optional})`}
              value={description}
              onChangeText={(value) => form.setValue('description', value)}
              onBlur={() => void form.trigger('description')}
              error={fieldError(form.formState.errors.description?.message)}
              icon="document-text-outline"
              testID="due-description-input"
            />

            <DatePicker
              label={`${t.dueDate} (${t.optional})`}
              value={dueDate}
              onChange={(value) => {
                form.setValue('dueDate', value);
                void form.trigger('dueDate');
              }}
              error={fieldError(form.formState.errors.dueDate?.message)}
              containerClassName="mb-0"
              testID="due-date-input"
            />
          </Card>

          <Card className="mb-4">
            <AppText variant="caption" className="mb-2 font-medium">
              {t.dueCategory}
            </AppText>
            <SegmentedControl
              value={category}
              options={categoryOptions}
              onChange={(value: DueCategory) => form.setValue('category', value)}
              className="mb-4"
              scrollable={false}
              testID="due-category-picker"
            />
            <TextField
              label={`${t.dueNotes} (${t.optional})`}
              value={notes}
              onChangeText={(value) => form.setValue('notes', value)}
              multiline
              containerClassName="mb-0"
              testID="due-notes-input"
            />
          </Card>

          {error ? (
            <StatePanel kind="error" title={t.somethingWrong} message={error} className="mb-4" />
          ) : null}

        </>
      )}
    </Screen>
  );
}
