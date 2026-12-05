import { useMemo, useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, usePathname, type Href } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import {
  AppText,
  BackToHomeButton,
  Card,
  IconButton,
  PrimaryButton,
  Screen,
  ScreenHeader,
  SectionHeader,
  SkeletonList,
  StatePanel,
  TextField,
} from '@/components/common';
import { UnitPicker } from '@/components/shopping';
import { unitLabel } from '@/constants/units';
import { categoryName } from '@/features/categories/repository';
import { useCategories } from '@/features/categories/useCategories';
import { resolveQuickAddEntries } from '@/features/quick-add/matching';
import { addQuickEntries } from '@/features/quick-add/repository';
import { useVoiceInput, type VoiceInputError } from '@/features/quick-add/useVoiceInput';
import { useProducts } from '@/features/products/useProducts';
import { useListDetails } from '@/features/shopping-lists/useListDetails';
import { useShoppingLists } from '@/features/shopping-lists/useShoppingLists';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { friendlyError } from '@/services/errors';
import {
  QUANTITY_UNITS,
  type Category,
  type QuantityUnit,
  type ShoppingList,
} from '@/types';
import { formatMoney, fromMinor, toMinor } from '@/utils/money';
import { goBackTo, listDetailHref } from '@/utils/navigation';
import { paramValue } from '@/utils/params';
import {
  parseQuickAdd,
  removeQuickAddEntry,
  replaceQuickAddEntry,
  serializeQuickAddEntry,
  type ParsedQuickAddEntry,
  type QuickAddErrorReason,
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

interface QuickAddDraftState {
  name: string;
  quantity: string;
  unit: QuantityUnit;
  price: string;
}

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
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [draft, setDraft] = useState<QuickAddDraftState | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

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
      setEditingIndex(null);
      setEditError(null);
      setText((current) => {
        const trimmed = current.replace(/\s+$/, '');
        return trimmed ? `${trimmed}\n${transcript}` : transcript;
      });
    },
  });

  const parsed = useMemo(() => parseQuickAdd(text), [text]);
  // Preview against the real catalog so the category and unit match what will
  // actually be written, including reused products and their default units.
  const entries = useMemo(
    () => resolveQuickAddEntries(products, parsed.entries),
    [parsed.entries, products],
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

  const handleTextChange = (value: string) => {
    if (editingIndex !== null) closeEditor();
    setText(value);
  };

  const startEdit = (index: number, entry: ParsedQuickAddEntry) => {
    setEditingIndex(index);
    setDraft({
      name: entry.name,
      quantity: String(entry.quantity),
      unit: entry.unit === 'other' ? 'piece' : entry.unit,
      price: entry.totalPriceMinor === undefined ? '' : String(fromMinor(entry.totalPriceMinor)),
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
      quantity,
      unit: draft.unit,
      totalPriceMinor,
    });
    setText((current) => replaceQuickAddEntry(current, editingIndex, replacement));
    closeEditor();
  };

  const removeEntry = (index: number) => {
    setText((current) => removeQuickAddEntry(current, index));
    if (editingIndex !== null) closeEditor();
  };

  const submit = async () => {
    if (!householdId || !listId) {
      setError(t.setupRequired);
      return;
    }
    if (entries.length === 0) {
      setError(t.quickAddNothing);
      return;
    }
    voice.stop();
    setSaving(true);
    setError(null);
    try {
      await addQuickEntries(householdId, listId, uid, parsed.entries);
      goBackTo(listDetailHref(listId), { from: pathname });
    } catch (cause) {
      setError(friendlyError(cause, t.saveError));
    } finally {
      setSaving(false);
    }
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

  return (
    <Screen testID="quick-add-screen">
      {back}
      <ScreenHeader
        title={t.quickAdd}
        subtitle={list.name}
        eyebrow={fixedList ? t.items : t.quickAdd}
      />
      <AppText variant="caption" muted className="mb-4">
        {t.quickAddSubtitle}
      </AppText>

      {!fixedList ? (
        <View className="mb-4">
          <AppText variant="caption" className="mb-2 font-medium">
            {t.quickAddListLabel}
          </AppText>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {editableLists.map((entry) => {
              const active = entry.id === listId;
              return (
                <Pressable
                  key={entry.id}
                  testID={`quick-add-list-${entry.id}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={entry.name}
                  onPress={() => setSelectedListId(entry.id)}
                  className="flex-row items-center gap-1.5 rounded-full border px-3 py-2 active:opacity-70"
                  style={{
                    borderColor: active ? palette.primary : palette.border,
                    backgroundColor: active ? `${palette.primary}14` : palette.surface,
                  }}
                >
                  <Ionicons
                    name={active ? 'checkmark-circle' : 'list-outline'}
                    size={14}
                    color={active ? palette.primary : palette.textMuted}
                  />
                  <AppText
                    variant="caption"
                    numberOfLines={1}
                    style={active ? { color: palette.primary, fontWeight: '600' } : undefined}
                  >
                    {entry.name}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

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
              xx
            />
          </Pressable>
        }
      />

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

      <SectionHeader title={t.quickAddPreview} icon="list-outline" className="mb-3" />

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
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t.save}
                        onPress={saveEdit}
                        testID="quick-add-edit-save"
                        className="min-h-10 flex-1 items-center justify-center rounded-full px-4 py-2 active:opacity-80"
                        style={{ backgroundColor: palette.primary }}
                      >
                        <AppText
                          variant="caption"
                          className="font-semibold"
                          style={{ color: palette.onPrimary }}
                        >
                          {t.save}
                        </AppText>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t.cancel}
                        onPress={closeEditor}
                        testID="quick-add-edit-cancel"
                        className="min-h-10 flex-1 items-center justify-center rounded-full border px-4 py-2 active:opacity-80"
                        style={{ borderColor: palette.border }}
                      >
                        <AppText variant="caption" className="font-semibold">
                          {t.cancel}
                        </AppText>
                      </Pressable>
                    </View>
                  </View>
                );
              }

              const category = categoryById.get(entry.categoryId);
              const tint = category?.color ?? palette.primary;
              const hasPrice = entry.totalPriceMinor !== undefined;
              return (
                <View
                  key={`${index}-${entry.raw}`}
                  className="flex-row items-start gap-3"
                  testID={`quick-add-entry-${index}`}
                >
                  <View
                    className="h-9 w-9 items-center justify-center rounded-xl"
                    style={{ backgroundColor: `${tint}18` }}
                  >
                    <Ionicons name="bag-handle-outline" size={17} color={tint} />
                  </View>
                  <View className="min-w-0 flex-1">
                    <AppText variant="heading" className="text-[15px]" numberOfLines={2}>
                      {entry.name}
                    </AppText>
                    <AppText variant="caption" muted className="text-[12px]">
                      {`${entry.quantity} ${unitLabel(entry.unit, undefined, language)} · ${
                        category ? categoryName(category, language) : entry.categoryId
                      }`}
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

      <PrimaryButton
        label={submitLabel}
        icon="add-circle-outline"
        loading={saving}
        disabled={entries.length === 0}
        onPress={() => void submit()}
        testID="quick-add-submit"
      />
    </Screen>
  );
}
