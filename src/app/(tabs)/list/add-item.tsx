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
import { NoteImagesPicker } from '@/components/notes';
import { useCategories } from '@/features/categories/useCategories';
import { useNoteImageDrafts } from '@/features/notes/useNoteImageDrafts';
import { productDisplayName } from '@/features/products/productMatching';
import { useProducts } from '@/features/products/useProducts';
import { useListDetails } from '@/features/shopping-lists/useListDetails';
import { addListItem } from '@/features/shopping-lists/repository';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import { paramValue } from '@/utils/params';
import { goBackTo } from '@/utils/navigation';
import type { NoteMode } from '@/utils/noteImages';
import type { ItemFormValues } from '@/utils/validation';
import { useSessionStore } from '@/store/session';

export default function AddItemScreen() {
  const t = useStrings();
  const language = useLanguage();
  const params = useLocalSearchParams<{ listId?: string | string[]; productId?: string | string[] }>();
  const listId = paramValue(params.listId);
  const productId = paramValue(params.productId);
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const uid = useSessionStore((state) => state.session?.uid ?? '');
  const { list, loading } = useListDetails(householdId, listId);
  const { products, loading: productsLoading } = useProducts(householdId);
  const { categories } = useCategories(householdId);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noteMode, setNoteMode] = useState<NoteMode>('text');
  const drafts = useNoteImageDrafts();

  const submit = async (values: ItemFormValues) => {
    if (!householdId || !listId) {
      setError(t.setupRequired);
      return;
    }
    setSubmitting(true);
    setError(null);
    const imageNote = noteMode === 'image';
    try {
      await addListItem(
        householdId,
        listId,
        uid,
        imageNote ? { ...values, notes: undefined } : values,
        imageNote ? drafts.images : [],
      );
      if (imageNote) drafts.commit();
      else drafts.discard();
      // Pop back to the already-mounted detail screen instead of mounting a
      // second copy of it after every save.
      goBackTo({ pathname: '/list/[id]', params: { id: listId } });
    } catch (cause) {
      setError(friendlyError(cause, t.saveError));
    } finally {
      setSubmitting(false);
    }
  };

  if (!householdId || !listId) {
    return (
      <Screen>
        <BackToHomeButton />
        <StatePanel kind="error" title={t.somethingWrong} message={t.setupRequired} />
      </Screen>
    );
  }
  if (loading || (productId && productsLoading)) {
    return (
      <Screen>
        <BackToHomeButton />
        <SkeletonList count={3} />
      </Screen>
    );
  }
  if (!list) {
    return (
      <Screen>
        <BackToHomeButton />
        <StatePanel kind="error" title={t.somethingWrong} message={t.listLocked} />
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

  const selectedProduct = products.find((entry) => entry.id === productId);
  const initialValues: ItemFormValues = {
    productId: selectedProduct?.id,
    productNameSnapshot: selectedProduct ? productDisplayName(selectedProduct, language) : '',
    quantity: 1,
    unit: selectedProduct?.defaultUnit ?? 'piece',
    customUnit: selectedProduct?.customUnit,
    categoryId: selectedProduct?.categoryId ?? categories[0]?.id ?? 'other',
    notes: undefined,
  };

  return (
    <Screen testID="add-item-screen">
      <BackToHomeButton />
      <ScreenHeader title={t.addProduct} subtitle={list.name} eyebrow={t.items} />
      <ItemForm
        key={productId ?? 'manual'}
        categories={categories}
        initialValues={initialValues}
        submitting={submitting}
        error={error}
        onSubmit={(values) => void submit(values)}
        onCancel={() => goBackTo({ pathname: '/list/[id]', params: { id: listId } })}
        noteMode={noteMode}
        onNoteModeChange={setNoteMode}
        noteImages={
          <NoteImagesPicker
            images={drafts.images}
            onAdd={drafts.add}
            onRemove={drafts.remove}
            busy={drafts.busy}
            error={drafts.error}
            available={drafts.available}
            testID="note-images-picker"
          />
        }
      />
    </Screen>
  );
}
