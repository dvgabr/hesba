import { useMemo, useRef, useState } from 'react';

import { useLocalSearchParams, usePathname, type Href } from 'expo-router';
import { View } from 'react-native';

import {
  AppText,
  BackToHomeButton,
  Card,
  IconBadge,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SectionHeader,
  SegmentedControl,
  SkeletonList,
  StatePanel,
  TextField,
} from '@/components/common';
import { UnitPicker } from '@/components/shopping';
import { categoryName } from '@/features/categories/repository';
import { useCategories } from '@/features/categories/useCategories';
import {
  categorySuggestionForId,
  resolveQuickAddEntries,
  suggestCategoryForName,
  suggestQuickAddCategories,
  suggestQuickAddProducts,
  suggestionDraft,
  type CategorySuggestion,
  type ProductSuggestion,
} from '@/features/quick-add/matching';
import { addQuickEntries, undoQuickEntries } from '@/features/quick-add/repository';
import { QuickAddCategorySuggestions } from '@/features/quick-add/components/QuickAddCategorySuggestions';
import { QuickAddEntryCard } from '@/features/quick-add/components/QuickAddEntryCard';
import { QuickAddEntryForm } from '@/features/quick-add/components/QuickAddEntryForm';
import { QuickAddSuggestions } from '@/features/quick-add/components/QuickAddSuggestions';
import {
  VoiceButton,
  VoiceLanguagePicker,
  VoiceStatusPanel,
} from '@/features/quick-add/components/QuickAddVoice';
import { useVoiceInput, type VoiceInputError } from '@/features/quick-add/useVoiceInput';
import { useProducts } from '@/features/products/useProducts';
import { useListDetails } from '@/features/shopping-lists/useListDetails';
import { useShoppingLists } from '@/features/shopping-lists/useShoppingLists';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import type { Category } from '@/types';
import { createId } from '@/utils/id';
import { fromMinor, toMinor } from '@/utils/money';
import { goBackTo, listDetailHref } from '@/utils/navigation';
import { paramValue } from '@/utils/params';
import { normalizeText } from '@/utils/search';
import {
  parseMultipleQuickAddItems,
  removeQuickAddEntry,
  replaceQuickAddEntry,
  serializeQuickAddEntry,
  type ParsedQuickAddEntry,
  type QuickAddErrorReason,
  type QuickAddWarningCode,
} from '@/utils/quickAdd';
import { usePreferencesStore } from '@/store/preferences';
import { useSessionStore } from '@/store/session';

import {
  EDITABLE_UNITS,
  EMPTY_STRUCTURED_DRAFT,
  PARSE_DEBOUNCE_MS,
  isEditable,
  type QuickAddDraftState,
  type QuickAddMode,
  type QuickAddViewProps,
  type SavedBatch,
  type StructuredDraftState,
} from './draft';

/** Typed category matches first, with the inferred category offered when different. */
function combineCategorySuggestions(
  typed: readonly CategorySuggestion[],
  suggested: CategorySuggestion | undefined,
  currentName: string,
): CategorySuggestion[] {
  if (!suggested) return [...typed];
  const current = normalizeText(currentName).trim();
  if (current === normalizeText(suggested.name).trim()) return [...typed];
  if (typed.some((entry) => entry.id === suggested.id)) return [...typed];
  return [suggested, ...typed].slice(0, 4);
}

/**
 * Shared body of the quick add screen. It is rendered both by the root tab
 * (`/quick-add`) and by the list stack (`/list/quick-add?listId=…`).
 */
export function QuickAddView({ fixedList = false }: QuickAddViewProps) {
  const t = useStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const pathname = usePathname();
  const params = useLocalSearchParams<{
    listId?: string | string[];
    from?: string | string[];
  }>();
  const paramListId = paramValue(params.listId);
  const returnTo = paramValue(params.from);
  const householdId = useSessionStore((state) => state.session?.householdId ?? null);
  const uid = useSessionStore((state) => state.session?.uid ?? '');
  const currency = usePreferencesStore((state) => state.currency);

  const { lists, loading: listsLoading } = useShoppingLists(householdId);
  const editableLists = useMemo(() => lists.filter(isEditable), [lists]);

  const [selectedListId, setSelectedListId] = useState<string | undefined>(undefined);
  const [text, setText] = useState('');
  const [mode, setMode] = useState<QuickAddMode>('natural');
  const [structured, setStructured] = useState<StructuredDraftState>(EMPTY_STRUCTURED_DRAFT);
  const [structuredError, setStructuredError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [draft, setDraft] = useState<QuickAddDraftState | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [structuredCategoryTouched, setStructuredCategoryTouched] = useState(false);
  const [editCategoryTouched, setEditCategoryTouched] = useState(false);
  /** Reused after a failed submit so retrying cannot duplicate the batch. */
  const operationIdRef = useRef<string | null>(null);
  const [savedBatch, setSavedBatch] = useState<SavedBatch | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [undoNotice, setUndoNotice] = useState<string | null>(null);

  // A list passed in the URL always wins (opened from list detail). Otherwise
  // keep the user's choice while it is still open, falling back to the most
  // recently updated editable list.
  const selectedIsEditable = editableLists.some((entry) => entry.id === selectedListId);
  const listId =
    paramListId ?? (selectedIsEditable ? selectedListId : undefined) ?? editableLists[0]?.id;
  const { list, loading } = useListDetails(householdId, listId ?? null);
  const { categories } = useCategories(householdId);
  const { products } = useProducts(householdId);

  const voice = useVoiceInput({
    onTranscript: (transcript) => {
      operationIdRef.current = null;
      setEditingIndex(null);
      setEditError(null);
      setText((current) => {
        const trimmed = current.replace(/\s+$/, '');
        return trimmed ? `${trimmed}\n${transcript}` : transcript;
      });
    },
  });

  // Every name the catalogue knows, in one list the parser uses to decide
  // whether the word after "و" starts a new item.
  const catalogueNames = useMemo(
    () =>
      products.flatMap((product) =>
        [
          product.name,
          product.nameEn,
          product.nameAr,
          ...(product.normalizedNames ?? []),
          ...(product.synonyms ?? []),
        ].filter(
          (value): value is string => typeof value === 'string' && value.length > 0,
        ),
      ),
    [products],
  );
  const parseOptions = useMemo(() => ({ knownProducts: catalogueNames }), [catalogueNames]);

  const debouncedText = useDebouncedValue(text, PARSE_DEBOUNCE_MS);
  const parsed = useMemo(
    () => parseMultipleQuickAddItems(debouncedText, parseOptions),
    [debouncedText, parseOptions],
  );
  // Preview against the real catalog so the category and unit match what will
  // actually be written, including reused products and their default units.
  const entries = useMemo(
    () => resolveQuickAddEntries(products, parsed.items, categories),
    [parsed.items, products, categories],
  );

  const lastEntry = entries.length > 0 ? entries[entries.length - 1] : undefined;
  // Products that finish the name being typed, from the family's own catalogue.
  const suggestions = useMemo(() => {
    if (mode !== 'natural' || !lastEntry) return [];
    return suggestQuickAddProducts(products, lastEntry.name, language, 3);
  }, [lastEntry, language, mode, products]);
  // The same catalogue autocomplete powers the fields form and the row editor.
  const structuredSuggestions = useMemo(
    () =>
      mode === 'structured'
        ? suggestQuickAddProducts(products, structured.name, language, 4)
        : [],
    [language, mode, products, structured.name],
  );
  const editSuggestions = useMemo(
    () => (draft ? suggestQuickAddProducts(products, draft.name, language, 4) : []),
    [draft, language, products],
  );
  const structuredAutoCategory = useMemo(
    () => suggestCategoryForName(products, categories, structured.name, language),
    [categories, language, products, structured.name],
  );
  const structuredTypedCategories = useMemo(
    () => suggestQuickAddCategories(categories, structured.categoryName, language, 3),
    [categories, language, structured.categoryName],
  );
  const structuredCategorySuggestions = useMemo(
    () =>
      combineCategorySuggestions(
        structuredTypedCategories,
        structuredAutoCategory,
        structured.categoryName,
      ),
    [structuredAutoCategory, structured.categoryName, structuredTypedCategories],
  );
  const editAutoCategory = useMemo(
    () =>
      draft?.name
        ? suggestCategoryForName(products, categories, draft.name, language)
        : undefined,
    [categories, draft, language, products],
  );
  const editTypedCategories = useMemo(
    () =>
      draft?.categoryName
        ? suggestQuickAddCategories(categories, draft.categoryName, language, 3)
        : [],
    [categories, draft, language],
  );
  const editCategorySuggestions = useMemo(
    () =>
      combineCategorySuggestions(
        editTypedCategories,
        editAutoCategory,
        draft?.categoryName ?? '',
      ),
    [draft, editAutoCategory, editTypedCategories],
  );
  const categoryById = useMemo(
    () => new Map<string, Category>(categories.map((category) => [category.id, category])),
    [categories],
  );

  const reasonLabel = (reason: QuickAddErrorReason) => {
    if (reason === 'quantity') return t.quickAddErrorQuantity;
    if (reason === 'price') return t.quickAddErrorPrice;
    return t.quickAddErrorName;
  };

  const warningLabel = (warning: QuickAddWarningCode) => {
    if (warning === 'ambiguousConjunction') return t.quickAddWarningConjunction;
    if (warning === 'unmatchedParenthesis') return t.quickAddWarningParenthesis;
    if (warning === 'unparsedNumbers') return t.quickAddWarningNumbers;
    return t.quickAddErrorName;
  };

  const voiceErrorLabel = (reason: VoiceInputError) => {
    if (reason === 'permission') return t.voicePermission;
    if (reason === 'unavailable') return t.voiceUnavailable;
    if (reason === 'no-speech') return t.voiceNoSpeech;
    if (reason === 'network') return t.voiceNetwork;
    return t.voiceError;
  };

  // A blocked permission can only be fixed outside the app: either system
  // settings (native) or the browser's site permissions (web).
  const voiceBlocked = voice.error === 'permission' && voice.permissionBlocked;
  const voiceMessage = voice.error
    ? voiceBlocked
      ? voice.canOpenSettings
        ? t.voicePermissionBlocked
        : t.voicePermissionBlockedWeb
      : voiceErrorLabel(voice.error)
    : undefined;

  const closeEditor = () => {
    setEditingIndex(null);
    setDraft(null);
    setEditError(null);
    setEditCategoryTouched(false);
  };

  const resetOperation = () => {
    operationIdRef.current = null;
  };

  const handleTextChange = (value: string) => {
    if (editingIndex !== null) closeEditor();
    resetOperation();
    setText(value);
  };

  const handleStructuredNameChange = (value: string) => {
    setStructuredError(null);
    setStructured((current) => {
      const next = { ...current, name: value };
      if (!structuredCategoryTouched) {
        next.categoryName =
          suggestCategoryForName(products, categories, value, language)?.name ?? '';
      }
      return next;
    });
  };

  const handleDraftChange = (patch: Partial<QuickAddDraftState>) => {
    if ('categoryName' in patch) setEditCategoryTouched(true);
    setDraft((current) => {
      if (!current) return current;
      const next = { ...current, ...patch };
      if ('name' in patch && !editCategoryTouched) {
        next.categoryName =
          suggestCategoryForName(products, categories, patch.name ?? '', language)?.name ?? '';
      }
      return next;
    });
  };

  const startEdit = (index: number, entry: ParsedQuickAddEntry) => {
    const category = entry.category
      ? entry.category.name
      : categoryById.get(entry.categoryId)
        ? categoryName(categoryById.get(entry.categoryId)!, language)
        : '';
    setEditingIndex(index);
    setEditCategoryTouched(false);
    setDraft({
      name: entry.name,
      note: entry.note ?? '',
      quantity: String(entry.quantity),
      unit: entry.unit === 'other' ? 'piece' : entry.unit,
      price: entry.totalPriceMinor === undefined ? '' : String(fromMinor(entry.totalPriceMinor)),
      categoryName: category,
    });
    setEditError(null);
  };

  const saveEdit = () => {
    if (editingIndex === null || !draft) return;
    const name = draft.name.trim();
    if (!name) {
      setEditError(t.quickAddErrorName);
      return;
    }
    const quantity = Number(draft.quantity.replace(',', '.'));
    if (!Number.isFinite(quantity) || quantity <= 0) {
      setEditError(t.quickAddErrorQuantity);
      return;
    }

    let totalPriceMinor: number | undefined;
    const priceText = draft.price.trim();
    if (priceText) {
      try {
        totalPriceMinor = toMinor(priceText);
      } catch {
        totalPriceMinor = undefined;
      }
      if (totalPriceMinor === undefined || totalPriceMinor <= 0) {
        setEditError(t.quickAddErrorPrice);
        return;
      }
    }

    const replacement = serializeQuickAddEntry(
      {
        name,
        note: draft.note.trim() || undefined,
        quantity,
        unit: draft.unit,
        totalPriceMinor,
        categoryName: draft.categoryName.trim() || undefined,
      },
      language,
    );
    resetOperation();
    setText((current) =>
      replaceQuickAddEntry(current, editingIndex, replacement, parseOptions),
    );
    closeEditor();
  };

  const removeEntry = (index: number) => {
    resetOperation();
    setText((current) => removeQuickAddEntry(current, index, parseOptions));
    if (editingIndex !== null) closeEditor();
  };

  const addStructuredEntry = () => {
    const name = structured.name.trim();
    if (!name) {
      setStructuredError(t.quickAddErrorName);
      return;
    }
    const quantity = Number(structured.quantity.replace(',', '.'));
    if (!Number.isFinite(quantity) || quantity <= 0) {
      setStructuredError(t.quickAddErrorQuantity);
      return;
    }

    let totalPriceMinor: number | undefined;
    const priceText = structured.price.trim();
    if (priceText) {
      try {
        totalPriceMinor = toMinor(priceText);
      } catch {
        totalPriceMinor = undefined;
      }
      if (totalPriceMinor === undefined || totalPriceMinor <= 0) {
        setStructuredError(t.quickAddErrorPrice);
        return;
      }
    }

    const line = serializeQuickAddEntry(
      {
        name,
        note: structured.note.trim() || undefined,
        quantity,
        unit: structured.unit,
        totalPriceMinor,
        categoryName: structured.categoryName.trim() || undefined,
      },
      language,
    );

    resetOperation();
    setEditingIndex(null);
    setText((current) => (current.trim() ? `${current.trim()}\n${line}` : line));
    setStructured((current) => ({
      ...current,
      name: '',
      note: '',
      price: '',
      categoryName: structuredCategoryTouched ? current.categoryName : '',
    }));
    setStructuredCategoryTouched(false);
    setStructuredError(null);
  };

  const submit = async () => {
    if (!householdId || !listId) {
      setError(t.setupRequired);
      return;
    }
    // The preview can lag the field by one debounce; submit what is on screen.
    const liveEntries =
      text === debouncedText
        ? entries
        : resolveQuickAddEntries(
            products,
            parseMultipleQuickAddItems(text, parseOptions).items,
            categories,
          );
    if (liveEntries.length === 0) {
      setError(t.quickAddNothing);
      return;
    }
    voice.stop();
    setSaving(true);
    setError(null);
    setUndoNotice(null);
    const operationId = operationIdRef.current ?? createId();
    operationIdRef.current = operationId;
    try {
      const result = await addQuickEntries(householdId, listId, uid, liveEntries, { operationId });
      operationIdRef.current = null;
      // Stay on the screen: the batch just written can be taken back in one
      // tap, and the next trip can be typed straight away.
      setSavedBatch({
        listId,
        count: result.added,
        itemIds: result.itemIds,
        productIds: result.createdProductIds,
        categoryIds: result.createdCategoryIds,
      });
      setText('');
      closeEditor();
    } catch (cause) {
      setError(friendlyError(cause, t.saveError));
    } finally {
      setSaving(false);
    }
  };

  const undoBatch = async () => {
    if (!savedBatch) return;
    setUndoing(true);
    setError(null);
    try {
      await undoQuickEntries(uid, {
        listId: savedBatch.listId,
        itemIds: savedBatch.itemIds,
        productIds: savedBatch.productIds,
        categoryIds: savedBatch.categoryIds,
      });
      setSavedBatch(null);
      setUndoNotice(t.quickAddUndone);
    } catch (cause) {
      setError(friendlyError(cause, t.saveError));
    } finally {
      setUndoing(false);
    }
  };

  const applySuggestion = (suggestion: ProductSuggestion) => {
    const index = entries.length - 1;
    const entry = entries[index];
    if (!entry) return;
    resetOperation();
    setText((current) =>
      replaceQuickAddEntry(
        current,
        index,
        serializeQuickAddEntry(suggestionDraft(entry, suggestion), language),
        parseOptions,
      ),
    );
    closeEditor();
  };

  const backTarget: Href =
    fixedList && listId ? listDetailHref(listId) : ((returnTo as Href | undefined) ?? '/(tabs)/home');
  const back = <BackToHomeButton returnTo={backTarget} />;

  if (!householdId) {
    return (
      <Screen>
        {back}
        <StatePanel kind="error" title={t.somethingWrong} message={t.setupRequired} />
      </Screen>
    );
  }

  if (!listId) {
    if (listsLoading) {
      return (
        <Screen>
          {back}
          <SkeletonList count={3} />
        </Screen>
      );
    }
    return (
      <Screen>
        {back}
        <ScreenHeader title={t.quickAdd} subtitle={t.tagline} />
        <StatePanel
          kind="empty"
          icon="list-outline"
          title={t.quickAddNoLists}
          message={t.quickAddNoListsHint}
        />
      </Screen>
    );
  }

  if (loading && !list) {
    return (
      <Screen>
        {back}
        <SkeletonList count={3} />
      </Screen>
    );
  }

  if (!list) {
    return (
      <Screen>
        {back}
        <StatePanel kind="error" title={t.somethingWrong} message={t.listLocked} />
      </Screen>
    );
  }

  if (!isEditable(list)) {
    return (
      <Screen>
        {back}
        <StatePanel kind="empty" title={list.name} message={t.quickAddLocked} />
      </Screen>
    );
  }

  const submitLabel = entries.length
    ? t.quickAddSubmitCount.replace('{count}', String(entries.length))
    : t.quickAddSubmit;
  const visibleWarnings = parsed.warnings.filter((warning) => warning !== 'missingProduct');
  // What the microphone has heard so far, so a long sentence shows its items
  // while it is still being spoken instead of only at the end.
  const interimNames =
    voice.listening && voice.interim
      ? parseMultipleQuickAddItems(voice.interim, parseOptions)
          .items.map((item) => item.name)
          .filter(Boolean)
      : [];

  return (
    <Screen
      testID="quick-add-screen"
      footer={
        <PrimaryButton
          label={submitLabel}
          icon="add-circle-outline"
          loading={saving}
          disabled={entries.length === 0}
          onPress={() => void submit()}
          testID="quick-add-submit"
        />
      }
    >
      {back}
      <ScreenHeader
        title={t.quickAdd}
        subtitle={list.name}
        eyebrow={fixedList ? t.items : t.quickAdd}
      />
      <AppText variant="caption" muted className="mb-4">
        {t.quickAddSubtitle}
      </AppText>

      {savedBatch ? (
        <Card className="mb-4">
          <View className="gap-2">
            <View className="flex-row items-center gap-2">
              <IconBadge icon="checkmark-circle-outline" color={palette.success} size="sm" />
              <AppText variant="heading" className="flex-1 text-[15px]">
                {t.quickAddSaved.replace('{count}', String(savedBatch.count))}
              </AppText>
            </View>
            <AppText variant="caption" muted>
              {t.quickAddSavedHint}
            </AppText>
            <View className="flex-row gap-2">
              <View className="flex-1">
                <PrimaryButton
                  label={undoing ? t.quickAddUndoing : t.quickAddUndo}
                  icon="arrow-undo-outline"
                  variant="secondary"
                  size="sm"
                  loading={undoing}
                  onPress={() => void undoBatch()}
                  testID="quick-add-undo"
                />
              </View>
              <View className="flex-1">
                <PrimaryButton
                  label={t.quickAddOpenList}
                  icon="list-outline"
                  size="sm"
                  onPress={() => goBackTo(listDetailHref(savedBatch.listId), { from: pathname })}
                  testID="quick-add-open-list"
                />
              </View>
            </View>
          </View>
        </Card>
      ) : null}

      {undoNotice ? (
        <StatePanel
          kind="neutral"
          icon="checkmark-circle-outline"
          title={undoNotice}
          className="mb-4"
        />
      ) : null}

      {!fixedList ? (
        <View className="mb-4">
          <AppText variant="caption" className="mb-2 font-medium">
            {t.quickAddListLabel}
          </AppText>
          <SegmentedControl
            value={listId}
            options={editableLists.map((entry) => ({
              value: entry.id,
              label: entry.name,
              icon: entry.id === listId ? 'checkmark-circle' : 'list-outline',
            }))}
            onChange={setSelectedListId}
            className=""
            testID="quick-add-list-picker"
          />
        </View>
      ) : null}

      <SegmentedControl
        value={mode}
        onChange={setMode}
        className="mb-4"
        testID="quick-add-mode"
        options={[
          { value: 'natural', label: t.quickAddModeNatural },
          { value: 'structured', label: t.quickAddModeStructured },
        ]}
      />

      {mode === 'natural' ? (
        <>
        <TextField
          label={t.quickAddInput}
          value={text}
          onChangeText={handleTextChange}
          placeholder={t.quickAddPlaceholder}
          hint={t.quickAddHint}
          icon="sparkles-outline"
          multiline
          autoCapitalize="sentences"
          testID="quick-add-input"
          rightAccessory={
            <VoiceButton
              listening={voice.listening}
              permissionBlocked={voice.permissionBlocked}
              onPress={voice.listening ? voice.stop : () => void voice.start()}
            />
          }
        />

        <QuickAddSuggestions
          suggestions={suggestions}
          currency={currency}
          onPick={applySuggestion}
        />

        <VoiceLanguagePicker
          supported={voice.supported}
          locale={voice.locale}
          onChange={voice.setLocale}
        />
        </>
      ) : (
        <Card className="mb-4">
          <View className="gap-3">
            <AppText variant="caption" muted>
              {t.quickAddStructuredHint}
            </AppText>
            <TextField
              label={t.productName}
              value={structured.name}
              onChangeText={handleStructuredNameChange}
              placeholder={t.quickAddStructuredNamePlaceholder}
              containerClassName="mb-0"
              testID="quick-add-structured-name"
            />
            <QuickAddSuggestions
              suggestions={structuredSuggestions}
              currency={currency}
              onPick={(suggestion) => {
                setStructuredError(null);
                const suggestedCategory = !structuredCategoryTouched
                  ? categorySuggestionForId(categories, suggestion.categoryId, language) ??
                    suggestCategoryForName(products, categories, suggestion.name, language)
                  : undefined;
                setStructured((current) => ({
                  ...current,
                  name: suggestion.name,
                  ...(suggestedCategory ? { categoryName: suggestedCategory.name } : {}),
                }));
              }}
              className=""
            />
            <View className="flex-row gap-3">
              <View className="flex-1">
                <TextField
                  label={t.quantity}
                  value={structured.quantity}
                  onChangeText={(value) =>
                    setStructured((current) => ({ ...current, quantity: value }))
                  }
                  keyboardType="decimal-pad"
                  containerClassName="mb-0"
                  testID="quick-add-structured-quantity"
                />
              </View>
              <View className="flex-1">
                <TextField
                  label={t.quickAddPriceLabel}
                  value={structured.price}
                  onChangeText={(value) =>
                    setStructured((current) => ({ ...current, price: value }))
                  }
                  keyboardType="decimal-pad"
                  containerClassName="mb-0"
                  testID="quick-add-structured-price"
                />
              </View>
            </View>
            <TextField
              label={t.quickAddNoteLabel}
              value={structured.note}
              onChangeText={(value) =>
                setStructured((current) => ({ ...current, note: value }))
              }
              placeholder={t.quickAddNoteHint}
              containerClassName="mb-0"
              testID="quick-add-structured-note"
            />
            <TextField
              label={t.quickAddCategoryLabel}
              value={structured.categoryName}
              onChangeText={(value) => {
                setStructuredCategoryTouched(true);
                setStructured((current) => ({ ...current, categoryName: value }));
              }}
              hint={t.quickAddCategoryHint}
              containerClassName="mb-0"
              testID="quick-add-structured-category"
            />
            <QuickAddCategorySuggestions
              suggestions={structuredCategorySuggestions}
              onPick={(suggestion) => {
                setStructuredError(null);
                setStructuredCategoryTouched(true);
                setStructured((current) => ({
                  ...current,
                  categoryName: suggestion.name,
                }));
              }}
            />
            <View>
              <AppText variant="caption" className="mb-2">
                {t.unit}
              </AppText>
              <UnitPicker
                units={EDITABLE_UNITS}
                value={structured.unit}
                onChange={(unit) => setStructured((current) => ({ ...current, unit }))}
              />
            </View>
            {structuredError ? (
              <AppText variant="caption" style={{ color: palette.danger }}>
                {structuredError}
              </AppText>
            ) : null}
            <PrimaryButton
              label={t.quickAddAddToPreview}
              icon="add-outline"
              variant="secondary"
              size="sm"
              onPress={addStructuredEntry}
              testID="quick-add-structured-add"
            />
          </View>
        </Card>
      )}

      <VoiceStatusPanel
        listening={voice.listening}
        interim={voice.interim}
        interimNames={interimNames}
        online={voice.online}
      />

      {voice.error ? (
        <StatePanel
          kind="error"
          title={t.voiceAdd}
          message={voiceMessage}
          actionLabel={voiceBlocked && voice.canOpenSettings ? t.voiceOpenSettings : undefined}
          onAction={
            voiceBlocked && voice.canOpenSettings ? () => void voice.openSettings() : undefined
          }
          className="mb-4"
        />
      ) : null}

      {error ? (
        <StatePanel
          kind="error"
          title={t.somethingWrong}
          message={error}
          className="mb-4"
        />
      ) : null}

      {parsed.errors.length > 0 ? (
        <StatePanel
          kind="error"
          title={t.quickAddErrors}
          message={parsed.errors
            .map((entry) => `“${entry.raw}” — ${reasonLabel(entry.reason)}`)
            .join('\n')}
          className="mb-4"
        />
      ) : null}

      {visibleWarnings.length > 0 ? (
        <StatePanel
          kind="neutral"
          icon="alert-circle-outline"
          title={t.quickAddNeedsReview}
          message={visibleWarnings.map(warningLabel).join('\n')}
          className="mb-4"
        />
      ) : null}

      <SectionHeader
        title={
          entries.length > 0
            ? t.quickAddDetected.replace('{count}', String(entries.length))
            : t.quickAddPreview
        }
        icon="list-outline"
        className="mb-3"
      />

      {entries.length === 0 ? (
        <StatePanel
          kind="neutral"
          icon={voice.supported ? 'mic-outline' : 'create-outline'}
          title={t.quickAddPreview}
          message={voice.supported ? t.quickAddEmptyVoice : t.quickAddEmpty}
          className="mb-4"
        />
      ) : (
        <Card className="mb-4">
          <View className="gap-4">
            {entries.map((entry, index) => {
              if (editingIndex === index && draft) {
                return (
                  <QuickAddEntryForm
                    key={`edit-${index}`}
                    draft={draft}
                    error={editError}
                    currency={currency}
                    suggestions={editSuggestions}
                    categorySuggestions={editCategorySuggestions}
                    onChange={handleDraftChange}
                    onPickSuggestion={(suggestion) => {
                      setDraft((current) => {
                        if (!current) return current;
                        const next = { ...current, name: suggestion.name };
                        if (!editCategoryTouched) {
                          const suggestedCategory =
                            categorySuggestionForId(
                              categories,
                              suggestion.categoryId,
                              language,
                            ) ??
                            suggestCategoryForName(
                              products,
                              categories,
                              suggestion.name,
                              language,
                            );
                          next.categoryName = suggestedCategory?.name ?? '';
                        }
                        return next;
                      });
                    }}
                    onPickCategorySuggestion={(suggestion) => {
                      setEditCategoryTouched(true);
                      setDraft((current) =>
                        current ? { ...current, categoryName: suggestion.name } : current,
                      );
                    }}
                    onSave={saveEdit}
                    onCancel={closeEditor}
                  />
                );
              }

              const category = categoryById.get(entry.categoryId);
              const categoryLabel = entry.categoryIsNew
                ? t.quickAddCategoryWillCreate.replace('{name}', entry.category?.name ?? '')
                : category
                  ? categoryName(category, language)
                  : entry.categoryId;
              return (
                <QuickAddEntryCard
                  key={`${index}-${entry.raw}`}
                  entry={entry}
                  index={index}
                  category={category}
                  categoryLabel={categoryLabel}
                  currency={currency}
                  onEdit={() => startEdit(index, entry)}
                  onRemove={() => removeEntry(index)}
                />
              );
            })}
          </View>
        </Card>
      )}

    </Screen>
  );
}
