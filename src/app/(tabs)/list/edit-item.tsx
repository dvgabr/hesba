import { useState } from 'react';

import { useLocalSearchParams } from 'expo-router';

import {
  BackToHomeButton,
  Screen,
  ScreenHeader,
  SkeletonList,
  StatePanel,
} from '@/components/common';
import { ItemForm } from '@/components/shopping';
import { NoteImagesEditor } from '@/components/notes/NoteImagesEditor';
import { useCategories } from '@/features/categories/useCategories';
import { useListDetails } from '@/features/shopping-lists/useListDetails';
import { updateListItem } from '@/features/shopping-lists/repository';
import { useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import { noteImagesOf } from '@/utils/noteImages';
import { paramValue } from '@/utils/params';
import { goBackTo } from '@/utils/navigation';
import type { ItemFormValues } from '@/utils/validation';
import { useSessionStore } from '@/store/session';

export default function EditItemScreen() {
  const t = useStrings();
  const params = useLocalSearchParams<{ listId?: string | string[]; itemId?: string | string[] }>();
  const listId = paramValue(params.listId);
  const itemId = paramValue(params.itemId);
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const uid = useSessionStore((state) => state.session?.uid ?? '');
  const { items, loading } = useListDetails(householdId, listId);
  const { categories } = useCategories(householdId);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const item = items.find((entry) => entry.id === itemId);

  const submit = async (values: ItemFormValues) => {
    if (!householdId || !listId || !itemId) {
      setError(t.setupRequired);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await updateListItem(householdId, listId, itemId, uid, values);
      goBackTo({ pathname: '/list/[id]', params: { id: listId } });
    } catch (cause) {
      setError(friendlyError(cause, t.saveError));
    } finally {
      setSubmitting(false);
    }
  };

  if (!householdId || !listId || !itemId) {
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
        <SkeletonList count={3} />
      </Screen>
    );
  }
  if (!item) {
    return (
      <Screen>
        <BackToHomeButton />
        <StatePanel kind="error" title={t.somethingWrong} message={t.noItems} />
      </Screen>
    );
  }
  if (item.status !== 'pending') {
    return (
      <Screen>
        <BackToHomeButton />
        <StatePanel kind="empty" title={item.productNameSnapshot} message={t.productLocked} />
      </Screen>
    );
  }

  const initialValues: ItemFormValues = {
    productId: item.productId,
    productNameSnapshot: item.productNameSnapshot,
    quantity: item.quantity,
    unit: item.unit,
    customUnit: item.customUnit,
    categoryId: item.categoryId,
    notes: item.notes,
  };

  return (
    <Screen testID="edit-item-screen">
      <BackToHomeButton />
      <ScreenHeader title={t.edit} subtitle={item.productNameSnapshot} eyebrow={t.items} />
      <ItemForm
        key={item.id}
        categories={categories}
        initialValues={initialValues}
        isEditing
        submitting={submitting}
        error={error}
        onSubmit={(values) => void submit(values)}
        onCancel={() => goBackTo({ pathname: '/list/[id]', params: { id: listId } })}
        noteImages={
          <NoteImagesEditor
            target={{ id: item.id, listId }}
            images={noteImagesOf(item)}
          />
        }
      />
    </Screen>
  );
}
