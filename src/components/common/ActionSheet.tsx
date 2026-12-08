import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from './AppText';
import { IconBadge, type IoniconName } from './IconBadge';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useIsRtl, useStrings } from '@/hooks/useStrings';

export interface SheetAction {
  key: string;
  label: string;
  description?: string;
  icon?: IoniconName;
  tint?: string;
  destructive?: boolean;
  disabled?: boolean;
  onPress: () => void;
}

export interface SheetChoice<T extends string> {
  value: T;
  label: string;
  description?: string;
  /** Colored dot used by category choices. */
  color?: string;
  icon?: IoniconName;
}

interface BaseSheetProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  testID?: string;
}

interface ActionSheetProps extends BaseSheetProps {
  actions: readonly SheetAction[];
  children?: ReactNode;
}

interface BottomSheetProps extends BaseSheetProps {
  children: ReactNode;
  /** Pinned primary action shown above Cancel, e.g. a sheet editor's Save. */
  action?: ReactNode;
}

/** Shared bottom-sheet frame for actions, pickers and small editors. */
export function BottomSheet({
  visible,
  title,
  subtitle,
  onClose,
  testID,
  action,
  children,
}: BottomSheetProps) {
  const t = useStrings();
  const isRtl = useIsRtl();
  const { palette } = useAppTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'flex-end', direction: isRtl ? 'rtl' : 'ltr' }}
        testID={testID}
      >
        <Pressable
          accessibilityLabel={t.close}
          accessibilityRole="button"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
          className="bg-black/40"
        />
        <View
          className="rounded-t-3xl border-t px-4 pt-3"
          style={{
            backgroundColor: palette.surface,
            borderTopColor: palette.border,
            paddingBottom: insets.bottom + 12,
            maxHeight: '100%',
          }}
        >
          <View className="mb-3 items-center">
            <View
              className="h-1 w-10 rounded-full"
              style={{ backgroundColor: palette.border }}
            />
          </View>
          {title ? (
            <AppText variant="heading" className="mb-1 px-1">
              {title}
            </AppText>
          ) : null}
          {subtitle ? (
            <AppText variant="caption" muted className="mb-3 px-1">
              {subtitle}
            </AppText>
          ) : null}
          <ScrollView
            bounces={false}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            style={{ flexShrink: 1 }}
            contentContainerStyle={{ paddingBottom: 4 }}
          >
            {children}
          </ScrollView>
          {action ? <View className="mt-2">{action}</View> : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.cancel}
            onPress={onClose}
            className="mt-2 min-h-12 items-center justify-center rounded-2xl active:opacity-70"
            style={{ backgroundColor: palette.surfaceMuted }}
          >
            <AppText variant="body" className="font-semibold">
              {t.cancel}
            </AppText>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Bottom sheet of related actions, used instead of stacking buttons on screen. */
export function ActionSheet({
  visible,
  title,
  subtitle,
  actions,
  onClose,
  testID,
  children,
}: ActionSheetProps) {
  const { palette } = useAppTheme();

  return (
    <BottomSheet
      visible={visible}
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      testID={testID}
    >
      {actions.map((action) => {
        const tint = action.destructive ? palette.danger : action.tint ?? palette.primary;
        return (
          <Pressable
            key={action.key}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            accessibilityState={{ disabled: action.disabled }}
            disabled={action.disabled}
            onPress={() => {
              onClose();
              action.onPress();
            }}
            testID={action.key}
            className="mb-1 flex-row items-center gap-3 rounded-2xl px-3 py-3 active:opacity-70"
            style={{
              backgroundColor: action.destructive ? `${tint}0D` : 'transparent',
              opacity: action.disabled ? 0.45 : 1,
            }}
          >
            <IconBadge icon={action.icon ?? 'ellipse-outline'} color={tint} size="sm" />
            <View className="min-w-0 flex-1">
              <AppText
                variant="body"
                className="font-semibold"
                style={action.destructive ? { color: tint } : undefined}
              >
                {action.label}
              </AppText>
              {action.description ? (
                <AppText variant="caption" muted className="mt-0.5 text-[12px]">
                  {action.description}
                </AppText>
              ) : null}
            </View>
            <Ionicons name="chevron-forward" size={16} color={palette.textMuted} />
          </Pressable>
        );
      })}
      {children}
    </BottomSheet>
  );
}

interface ChoiceSheetProps<T extends string> extends BaseSheetProps {
  choices: readonly SheetChoice<T>[];
  value: T;
  onSelect: (value: T) => void;
}

/**
 * Single-choice sheet for filters and pickers that would otherwise push the
 * screen content far below the fold.
 */
export function ChoiceSheet<T extends string>({
  visible,
  title,
  subtitle,
  choices,
  value,
  onSelect,
  onClose,
  testID,
}: ChoiceSheetProps<T>) {
  const { palette } = useAppTheme();

  return (
    <BottomSheet
      visible={visible}
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      testID={testID}
    >
      {choices.map((choice) => {
        const selected = choice.value === value;
        const tint = choice.color ?? palette.primary;
        return (
          <Pressable
            key={choice.value}
            accessibilityRole="button"
            accessibilityLabel={choice.label}
            accessibilityState={{ selected }}
            onPress={() => {
              onSelect(choice.value);
              onClose();
            }}
            className="mb-1 flex-row items-center gap-3 rounded-2xl px-3 py-3 active:opacity-70"
            style={{ backgroundColor: selected ? `${tint}12` : 'transparent' }}
          >
            {choice.icon ? (
              <IconBadge icon={choice.icon} color={tint} size="sm" />
            ) : choice.color ? (
              <View
                className="h-8 w-8 items-center justify-center rounded-xl"
                style={{ backgroundColor: `${tint}1A` }}
              >
                <View className="h-3 w-3 rounded-full" style={{ backgroundColor: tint }} />
              </View>
            ) : (
              <IconBadge icon="apps-outline" color={tint} size="sm" />
            )}
            <View className="min-w-0 flex-1">
              <AppText variant="body" className="font-semibold" numberOfLines={1}>
                {choice.label}
              </AppText>
              {choice.description ? (
                <AppText variant="caption" muted className="mt-0.5 text-[12px]" numberOfLines={2}>
                  {choice.description}
                </AppText>
              ) : null}
            </View>
            {selected ? (
              <Ionicons name="checkmark-circle" size={20} color={tint} />
            ) : (
              <View
                className="h-5 w-5 rounded-full border"
                style={{ borderColor: palette.border }}
              />
            )}
          </Pressable>
        );
      })}
    </BottomSheet>
  );
}
