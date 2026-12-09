import { useMemo, useRef, useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, usePathname, type Href } from 'expo-router';
import { ActivityIndicator, Pressable, View } from 'react-native';

import {
  AppText,
  BackToHomeButton,
  Card,
  IconBadge,
  IconButton,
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
import { unitLabel } from '@/constants/units';
import { categoryName } from '@/features/categories/repository';
import { useCategories } from '@/features/categories/useCategories';
import {
  resolveQuickAddEntries,
  suggestProducts,
  suggestionDraft,
  type ProductSuggestion,
} from '@/features/quick-add/matching';
import { addQuickEntries, undoQuickEntries } from '@/features/quick-add/repository';
import { useVoiceInput, type VoiceInputError } from '@/features/quick-add/useVoiceInput';
import { useProducts } from '@/features/products/useProducts';
import { useListDetails } from '@/features/shopping-lists/useListDetails';
import { useShoppingLists } from '@/features/shopping-lists/useShoppingLists';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import {
  QUANTITY_UNITS,
  type Category,
  type QuantityUnit,
  type ShoppingList,
} from '@/types';
import { createId } from '@/utils/id';
import { formatMoney, fromMinor, toMinor } from '@/utils/money';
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

function isEditable(list: ShoppingList): boolean {
  return list.status === 'active' || list.status === 'draft';
}

/**
 * Units the preview editor can offer. `other` needs a free-text unit that the
 * canonical quick-add line cannot round-trip, so it stays out of quick add.
 */
const EDITABLE_UNITS: readonly QuantityUnit[] = QUANTITY_UNITS.filter(
  (unit) => unit !== 'other',
);

type QuickAddMode = 'natural' | 'structured';

/**
 * How long the field waits before it re-parses. Short enough to feel live,
 * long enough that a fast typist is not parsed on every keystroke.
 */
const PARSE_DEBOUNCE_MS = 180;

/** What the last successful submit wrote, so it can be taken back in one tap. */
interface SavedBatch {
  listId: string;
  count: number;
  itemIds: string[];
  productIds: string[];
  categoryIds: string[];
}

interface QuickAddDraftState {
  name: string;
  note: string;
  quantity: string;
  unit: QuantityUnit;
  price: string;
  categoryName: string;
}

interface StructuredDraftState {
  name: string;
  note: string;
  quantity: string;
  unit: QuantityUnit;
  price: string;
  categoryName: string;
}

const EMPTY_STRUCTURED_DRAFT: StructuredDraftState = {
  name: '',
  note: '',
  quantity: '1',
  unit: 'piece',
  price: '',
  categoryName: '',
};

interface QuickAddViewProps {
  /**
   * Opened from a list's detail screen: the list is fixed and the header
   * returns there. The tab entry opens without one and lets the user choose.
   */
  fixedList?: boolean;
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
        [product.name, product.nameEn, product.nameAr, ...(product.normalizedNames ?? [])].filter(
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
    const target = normalizeText(lastEntry.name);
    if (target.length < 2) return [];
    return suggestProducts(products, lastEntry.name, 4)
      .filter((suggestion) => normalizeText(suggestion.name) !== target)
      .slice(0, 3);
  }, [lastEntry, mode, products]);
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
  };

  const resetOperation = () => {
    operationIdRef.current = null;
  };

  const handleTextChange = (value: string) => {
    if (editingIndex !== null) closeEditor();
    resetOperation();
    setText(value);
  };

  const startEdit = (index: number, entry: ParsedQuickAddEntry) => {
    const category = entry.category
      ? entry.category.name
      : categoryById.get(entry.categoryId)
        ? categoryName(categoryById.get(entry.categoryId)!, language)
        : '';
    setEditingIndex(index);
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

    const replacement = serializeQuickAddEntry({
      name,
      note: draft.note.trim() || undefined,
      quantity,
      unit: draft.unit,
      totalPriceMinor,
      categoryName: draft.categoryName.trim() || undefined,
    });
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

    const line = serializeQuickAddEntry({
      name,
      note: structured.note.trim() || undefined,
      quantity,
      unit: structured.unit,
      totalPriceMinor,
      categoryName: structured.categoryName.trim() || undefined,
    });

    resetOperation();
    setEditingIndex(null);
    setText((current) => (current.trim() ? `${current.trim()}\n${line}` : line));
    setStructured((current) => ({ ...current, name: '', note: '', price: '' }));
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
        serializeQuickAddEntry(suggestionDraft(entry, suggestion)),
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
            <Pressable
              testID="quick-add-voice-button"
              accessibilityRole="button"
              accessibilityLabel={voice.listening ? t.voiceStop : t.voiceAdd}
              accessibilityState={{ busy: voice.listening }}
              onPress={voice.listening ? voice.stop : () => void voice.start()}
              className="h-9 w-9 items-center justify-center rounded-full active:opacity-70"
              style={{
                backgroundColor: voice.listening
                  ? palette.danger
                  : voice.permissionBlocked
                    ? `${palette.danger}18`
                    : `${palette.primary}18`,
              }}
            >
              <Ionicons
                name={
                  voice.listening ? 'stop' : voice.permissionBlocked ? 'mic-off-outline' : 'mic-outline'
                }
                size={19}
                color={
                  voice.listening
                    ? '#FFFFFF'
                    : voice.permissionBlocked
                      ? palette.danger
                      : palette.primary
                }
              />
            </Pressable>
          }
        />

        {suggestions.length > 0 ? (
          <View className="mb-4">
            <AppText variant="caption" muted className="mb-2">
              {t.quickAddSuggestions}
            </AppText>
            <View className="flex-row flex-wrap gap-2">
              {suggestions.map((suggestion) => (
                <Pressable
                  key={suggestion.id}
                  accessibilityRole="button"
                  accessibilityLabel={suggestion.name}
                  onPress={() => applySuggestion(suggestion)}
                  className="min-h-11 flex-row items-center gap-2 rounded-full border px-3 active:opacity-70"
                  style={{ borderColor: palette.border, backgroundColor: palette.surface }}
                  testID={`quick-add-suggestion-${suggestion.id}`}
                >
                  <Ionicons name="add-circle-outline" size={16} color={palette.primary} />
                  <AppText variant="caption">{suggestion.name}</AppText>
                  {suggestion.lastPriceMinor !== undefined ? (
                    <AppText variant="caption" muted>
                      {t.quickAddSuggestionPrice.replace(
                        '{price}',
                        formatMoney(suggestion.lastPriceMinor, currency),
                      )}
                    </AppText>
                  ) : null}
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {voice.supported ? (
          <View className="mb-4 flex-row flex-wrap items-center gap-2">
            <AppText variant="caption" muted>
              {t.voiceLanguage}
            </AppText>
            {(
              [
                { locale: 'ar-EG', label: t.voiceLanguageArabic },
                { locale: 'en-US', label: t.voiceLanguageEnglish },
              ] as const
            ).map((choice) => {
              const active = voice.locale === choice.locale;
              return (
                <Pressable
                  key={choice.locale}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${t.voiceLanguage}: ${choice.label}`}
                  onPress={() => voice.setLocale(choice.locale)}
                  className="min-h-11 items-center justify-center rounded-full border px-3 active:opacity-70"
                  style={{
                    borderColor: active ? palette.primary : palette.border,
                    backgroundColor: active ? `${palette.primary}14` : 'transparent',
                  }}
                  testID={`quick-add-voice-locale-${choice.locale}`}
                >
                  <AppText
                    variant="caption"
                    style={{ color: active ? palette.primary : palette.textMuted }}
                  >
                    {choice.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        ) : null}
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
              onChangeText={(value) =>
                setStructured((current) => ({ ...current, name: value }))
              }
              placeholder={t.quickAddStructuredNamePlaceholder}
              containerClassName="mb-0"
              testID="quick-add-structured-name"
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
              onChangeText={(value) =>
                setStructured((current) => ({ ...current, categoryName: value }))
              }
              hint={t.quickAddCategoryHint}
              containerClassName="mb-0"
              testID="quick-add-structured-category"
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

      {voice.listening ? (
        <View
          className="mb-4 flex-row items-center gap-2 rounded-xl border px-3 py-2.5"
          style={{ borderColor: `${palette.primary}44`, backgroundColor: `${palette.primary}0F` }}
        >
          <ActivityIndicator size="small" color={palette.primary} />
          <View className="min-w-0 flex-1">
            <AppText variant="caption" style={{ color: palette.primary }}>
              {t.voiceListening}
            </AppText>
            {voice.interim ? (
              <AppText variant="caption" muted className="mt-0.5" numberOfLines={2}>
                {voice.interim}
              </AppText>
            ) : null}
            {interimNames.length > 0 ? (
              <AppText variant="caption" muted className="mt-0.5" numberOfLines={1}>
                {`${t.quickAddInterim}: ${interimNames.join(' · ')}`}
              </AppText>
            ) : null}
            {voice.online ? (
              <AppText variant="caption" muted className="mt-1">
                {t.voiceOnline}
              </AppText>
            ) : null}
          </View>
        </View>
      ) : null}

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
                  <View
                    key={`edit-${index}`}
                    className="gap-3 rounded-xl border p-3"
                    style={{ borderColor: palette.border }}
                    testID="quick-add-edit-form"
                  >
                    <TextField
                      label={t.productName}
                      value={draft.name}
                      onChangeText={(value) =>
                        setDraft((current) => (current ? { ...current, name: value } : current))
                      }
                      containerClassName="mb-0"
                      testID="quick-add-edit-name"
                    />
                    <TextField
                      label={t.quickAddNoteLabel}
                      value={draft.note}
                      onChangeText={(value) =>
                        setDraft((current) => (current ? { ...current, note: value } : current))
                      }
                      placeholder={t.quickAddNoteHint}
                      containerClassName="mb-0"
                      testID="quick-add-edit-note"
                    />
                    <View className="flex-row gap-3">
                      <View className="flex-1">
                        <TextField
                          label={t.quantity}
                          value={draft.quantity}
                          onChangeText={(value) =>
                            setDraft((current) =>
                              current ? { ...current, quantity: value } : current,
                            )
                          }
                          keyboardType="decimal-pad"
                          containerClassName="mb-0"
                          testID="quick-add-edit-quantity"
                        />
                      </View>
                      <View className="flex-1">
                        <TextField
                          label={t.quickAddPriceLabel}
                          value={draft.price}
                          onChangeText={(value) =>
                            setDraft((current) =>
                              current ? { ...current, price: value } : current,
                            )
                          }
                          keyboardType="decimal-pad"
                          containerClassName="mb-0"
                          testID="quick-add-edit-price"
                        />
                      </View>
                    </View>
                    <TextField
                      label={t.quickAddCategoryLabel}
                      value={draft.categoryName}
                      onChangeText={(value) =>
                        setDraft((current) =>
                          current ? { ...current, categoryName: value } : current,
                        )
                      }
                      hint={t.quickAddCategoryHint}
                      containerClassName="mb-0"
                      testID="quick-add-edit-category"
                    />
                    <View>
                      <AppText variant="caption" className="mb-2">
                        {t.unit}
                      </AppText>
                      <UnitPicker
                        units={EDITABLE_UNITS}
                        value={draft.unit}
                        onChange={(unit) =>
                          setDraft((current) => (current ? { ...current, unit } : current))
                        }
                      />
                    </View>
                    {editError ? (
                      <AppText variant="caption" style={{ color: palette.danger }}>
                        {editError}
                      </AppText>
                    ) : null}
                    <View className="flex-row gap-2">
                      <View className="flex-1">
                        <PrimaryButton
                          label={t.save}
                          size="sm"
                          onPress={saveEdit}
                          testID="quick-add-edit-save"
                        />
                      </View>
                      <View className="flex-1">
                        <PrimaryButton
                          label={t.cancel}
                          size="sm"
                          variant="secondary"
                          onPress={closeEditor}
                          testID="quick-add-edit-cancel"
                        />
                      </View>
                    </View>
                  </View>
                );
              }

              const category = categoryById.get(entry.categoryId);
              const tint = category?.color ?? palette.primary;
              const hasPrice = entry.totalPriceMinor !== undefined;
              const categoryLabel = entry.categoryIsNew
                ? t.quickAddCategoryWillCreate.replace('{name}', entry.category?.name ?? '')
                : category
                  ? categoryName(category, language)
                  : entry.categoryId;
              return (
                <View
                  key={`${index}-${entry.raw}`}
                  className="flex-row items-start gap-3"
                  testID={`quick-add-entry-${index}`}
                >
                  <IconBadge icon="bag-handle-outline" color={tint} size="sm" />
                  <View className="min-w-0 flex-1">
                    <AppText variant="heading" className="text-[15px]" numberOfLines={2}>
                      {entry.name}
                    </AppText>
                    {entry.note ? (
                      <AppText variant="caption" muted className="text-[12px]" numberOfLines={2}>
                        {`${t.quickAddNotePrefix} ${entry.note}`}
                      </AppText>
                    ) : null}
                    <AppText variant="caption" muted className="text-[12px]">
                      {`${entry.quantity} ${unitLabel(entry.unit, undefined, language)} · ${categoryLabel}`}
                    </AppText>
                    <AppText
                      variant="caption"
                      className="mt-0.5 text-[11px]"
                      style={{ color: hasPrice ? palette.success : palette.textMuted }}
                    >
                      {hasPrice ? t.quickAddWillAddEstimate : t.quickAddWillAdd}
                    </AppText>
                  </View>
                  <View className="shrink-0 items-end gap-1">
                    {hasPrice ? (
                      <AppText variant="heading" style={{ writingDirection: 'ltr' }}>
                        {formatMoney(entry.totalPriceMinor ?? 0, currency)}
                      </AppText>
                    ) : (
                      <AppText variant="caption" muted>
                        {t.quickAddNoPrice}
                      </AppText>
                    )}
                    <View className="flex-row">
                      <IconButton
                        icon="pencil-outline"
                        label={t.edit}
                        size="sm"
                        onPress={() => startEdit(index, entry)}
                        testID={`quick-add-edit-${index}`}
                      />
                      <IconButton
                        icon="trash-outline"
                        label={t.remove}
                        tone="danger"
                        size="sm"
                        onPress={() => removeEntry(index)}
                        testID={`quick-add-remove-${index}`}
                      />
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </Card>
      )}

    </Screen>
  );
}
