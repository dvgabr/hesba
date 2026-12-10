import { useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { AppText } from './AppText';
import { BottomSheet } from './ActionSheet';
import { PrimaryButton } from './PrimaryButton';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useIsRtl, useLanguage, useStrings } from '@/hooks/useStrings';
import {
  formatDate,
  formatMonthYear,
  gregorianMonthGrid,
  isoDateToTimestamp,
  isValidIsoDate,
  localIsoDate,
  type MonthCell,
} from '@/utils/dates';

/** Compact weekday headings; every day is read out in full by screen readers. */
const WEEKDAY_LABELS: Record<'en' | 'ar', readonly string[]> = {
  en: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
  ar: ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'],
};

interface MonthCursor {
  year: number;
  month: number;
}

function monthOf(iso: string): MonthCursor {
  return { year: Number(iso.slice(0, 4)), month: Number(iso.slice(5, 7)) };
}

function shiftMonth(cursor: MonthCursor, delta: number): MonthCursor {
  const index = cursor.year * 12 + (cursor.month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/**
 * A date field that opens a calendar instead of a keyboard.
 *
 * The collapsed field matches `TextField`, so forms keep one visual rhythm, but
 * tapping it opens a bottom sheet with a real month grid, month arrows, today
 * and clear shortcuts, and a preview of the highlighted day. The sheet edits a
 * draft and only writes through Done, so cancelling never changes a form value.
 *
 * The stored value is always a local `YYYY-MM-DD` day. `onChange` is not called
 * with a malformed date, and a restored bad value simply shows as empty.
 */
export function DatePicker({
  label,
  value,
  onChange,
  hint,
  error,
  testID,
  containerClassName = 'mb-4',
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  hint?: string;
  error?: string;
  testID?: string;
  containerClassName?: string;
}) {
  const t = useStrings();
  const language = useLanguage();
  const isRtl = useIsRtl();
  const { palette } = useAppTheme();
  const today = localIsoDate();
  // Restored records can hold a malformed day; the field then starts empty
  // rather than drawing a grid of NaNs.
  const stored = isValidIsoDate(value) ? value : '';

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(stored);
  const [cursor, setCursor] = useState(() => monthOf(stored || today));

  const display = stored ? formatDate(isoDateToTimestamp(stored), language) : '';

  const openSheet = () => {
    // Every opening starts again from the stored value, so a cancelled pick
    // never leaves the next sheet on a different month.
    setDraft(stored);
    setCursor(monthOf(stored || today));
    setOpen(true);
  };

  const selectDay = (iso: string) => {
    setDraft(iso);
    setCursor(monthOf(iso));
  };

  const moveMonth = (delta: number) => setCursor((current) => shiftMonth(current, delta));

  const cells: MonthCell[] = gregorianMonthGrid(cursor.year, cursor.month);

  const chevronBack = isRtl ? 'chevron-forward' : 'chevron-back';
  const chevronForward = isRtl ? 'chevron-back' : 'chevron-forward';

  return (
    <View className={containerClassName}>
      <AppText variant="caption" className="mb-2 font-medium">
        {label}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityValue={{ text: display || t.dateNotSet }}
        accessibilityState={{ expanded: open }}
        onPress={openSheet}
        testID={testID}
        className="min-h-12 flex-row items-center gap-2 rounded-xl border px-3 active:opacity-80"
        style={{
          backgroundColor: palette.surface,
          borderColor: error ? palette.danger : palette.border,
        }}
      >
        <Ionicons name="calendar-outline" size={18} color={palette.textMuted} />
        <AppText
          variant="caption"
          className="min-w-0 flex-1 py-3 text-[15px]"
          numberOfLines={1}
          style={{ color: stored ? palette.text : palette.textMuted }}
        >
          {display || t.dateNotSet}
        </AppText>
        <Ionicons name="chevron-down" size={16} color={palette.textMuted} />
      </Pressable>
      {error ? (
        <View className="mt-1.5 flex-row items-start gap-1.5">
          <Ionicons name="alert-circle" size={13} color={palette.danger} style={{ marginTop: 2 }} />
          <AppText variant="caption" className="flex-1" style={{ color: palette.danger }}>
            {error}
          </AppText>
        </View>
      ) : hint ? (
        <AppText variant="caption" muted className="mt-1">
          {hint}
        </AppText>
      ) : null}

      <BottomSheet
        visible={open}
        title={label}
        subtitle={t.dateSheetHint}
        onClose={() => setOpen(false)}
        testID={testID ? `${testID}-sheet` : undefined}
        action={
          <PrimaryButton
            label={t.dateDone}
            icon="checkmark"
            onPress={() => {
              onChange(draft);
              setOpen(false);
            }}
            testID={testID ? `${testID}-done` : undefined}
          />
        }
      >
        <View
          className="mb-3 flex-row items-center gap-3 rounded-2xl border px-3 py-2.5"
          style={{ borderColor: palette.border, backgroundColor: palette.surfaceMuted }}
        >
          <View
            className="h-11 w-11 items-center justify-center rounded-xl"
            style={{ backgroundColor: `${palette.primary}18` }}
          >
            <AppText className="text-[17px] font-bold" style={{ color: palette.primary }}>
              {draft ? Number(draft.slice(8, 10)) : '—'}
            </AppText>
          </View>
          <View className="min-w-0 flex-1">
            <AppText variant="body" className="font-semibold" numberOfLines={1}>
              {draft ? formatDate(isoDateToTimestamp(draft), language) : t.dateNotSet}
            </AppText>
          </View>
        </View>

        <View className="mb-2 flex-row items-center justify-between gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.datePreviousMonth}
            onPress={() => moveMonth(-1)}
            testID={testID ? `${testID}-month-back` : undefined}
            className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
            style={{ backgroundColor: palette.surfaceMuted }}
          >
            <Ionicons name={chevronBack} size={18} color={palette.text} />
          </Pressable>
          <AppText variant="body" className="flex-1 text-center font-semibold" numberOfLines={1}>
            {formatMonthYear(cursor.year, cursor.month, language)}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.dateNextMonth}
            onPress={() => moveMonth(1)}
            testID={testID ? `${testID}-month-forward` : undefined}
            className="h-10 w-10 items-center justify-center rounded-full active:opacity-70"
            style={{ backgroundColor: palette.surfaceMuted }}
          >
            <Ionicons name={chevronForward} size={18} color={palette.text} />
          </Pressable>
        </View>

        <View className="mb-1 flex-row">
          {WEEKDAY_LABELS[language].map((day, index) => (
            <AppText
              key={`${day}-${index}`}
              variant="label"
              muted
              className="flex-1 text-center text-[10px]"
            >
              {day}
            </AppText>
          ))}
        </View>

        {Array.from({ length: 6 }, (_, weekIndex) => (
          <View key={`week-${weekIndex}`} className="flex-row">
            {cells.slice(weekIndex * 7, weekIndex * 7 + 7).map((cell) => {
              const selected = draft === cell.iso;
              const isToday = cell.iso === today;
              return (
                <Pressable
                  key={cell.iso}
                  accessibilityRole="button"
                  accessibilityLabel={formatDate(isoDateToTimestamp(cell.iso), language)}
                  accessibilityState={{ selected }}
                  onPress={() => selectDay(cell.iso)}
                  testID={testID ? `${testID}-day-${cell.iso}` : undefined}
                  className="m-0.5 h-10 flex-1 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: selected ? palette.primary : 'transparent',
                    borderWidth: isToday && !selected ? 1 : 0,
                    borderColor: palette.primary,
                    opacity: cell.outside ? 0.42 : 1,
                  }}
                >
                  <AppText
                    className="text-[14px] font-semibold leading-[18px]"
                    style={{ color: selected ? palette.onPrimary : palette.text }}
                  >
                    {cell.day}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        ))}

        <View className="mt-3 flex-row gap-2">
          <View className="flex-1">
            <PrimaryButton
              label={t.dateToday}
              icon="today-outline"
              size="sm"
              variant="secondary"
              onPress={() => selectDay(today)}
              testID={testID ? `${testID}-today` : undefined}
            />
          </View>
          {draft ? (
            <View className="flex-1">
              <PrimaryButton
                label={t.dateClear}
                icon="close"
                size="sm"
                variant="ghost"
                onPress={() => setDraft('')}
                testID={testID ? `${testID}-clear` : undefined}
              />
            </View>
          ) : null}
        </View>
      </BottomSheet>
    </View>
  );
}
