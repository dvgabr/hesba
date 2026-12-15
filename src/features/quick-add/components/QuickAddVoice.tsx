import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { AppText } from '@/components/common';
import type { VoiceLocale } from '@/features/quick-add/useVoiceInput';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';

/**
 * The microphone parts of the quick add screen.
 *
 * Three small pieces rather than one: the button lives inside the text field,
 * the language chips sit under the suggestions, and the status panel appears
 * while dictation is running. They share one file because they share the same
 * state and would otherwise drift apart.
 */

interface VoiceButtonProps {
  listening: boolean;
  permissionBlocked: boolean;
  onPress: () => void;
}

/** Microphone toggle shown inside the text field. */
export function VoiceButton({ listening, permissionBlocked, onPress }: VoiceButtonProps) {
  const t = useStrings();
  const { palette } = useAppTheme();
  return (
    <Pressable
      testID="quick-add-voice-button"
      accessibilityRole="button"
      accessibilityLabel={listening ? t.voiceStop : t.voiceAdd}
      accessibilityState={{ busy: listening }}
      onPress={onPress}
      className="h-9 w-9 items-center justify-center rounded-full active:opacity-70"
      style={{
        backgroundColor: listening
          ? palette.danger
          : permissionBlocked
            ? `${palette.danger}18`
            : `${palette.primary}18`,
      }}
    >
      <Ionicons
        name={listening ? 'stop' : permissionBlocked ? 'mic-off-outline' : 'mic-outline'}
        size={19}
        color={listening ? '#FFFFFF' : permissionBlocked ? palette.danger : palette.primary}
      />
    </Pressable>
  );
}

interface VoiceLanguagePickerProps {
  supported: boolean;
  locale: VoiceLocale;
  onChange: (locale: VoiceLocale) => void;
}

/** Arabic or English recognition; hidden when the device cannot listen. */
export function VoiceLanguagePicker({ supported, locale, onChange }: VoiceLanguagePickerProps) {
  const t = useStrings();
  const { palette } = useAppTheme();
  if (!supported) return null;

  const choices = [
    { locale: 'ar-EG' as const, label: t.voiceLanguageArabic },
    { locale: 'en-US' as const, label: t.voiceLanguageEnglish },
  ];

  return (
    <View className="mb-4 flex-row flex-wrap items-center gap-2">
      <AppText variant="caption" muted>
        {t.voiceLanguage}
      </AppText>
      {choices.map((choice) => {
        const active = locale === choice.locale;
        return (
          <Pressable
            key={choice.locale}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${t.voiceLanguage}: ${choice.label}`}
            onPress={() => onChange(choice.locale)}
            className="min-h-11 items-center justify-center rounded-full border px-3 active:opacity-70"
            style={{
              borderColor: active ? palette.primary : palette.border,
              backgroundColor: active ? `${palette.primary}14` : 'transparent',
            }}
            testID={`quick-add-voice-locale-${choice.locale}`}
          >
            <AppText variant="caption" style={{ color: active ? palette.primary : palette.textMuted }}>
              {choice.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

interface VoiceStatusPanelProps {
  listening: boolean;
  interim: string;
  /** Items heard so far, while the sentence is still being spoken. */
  interimNames: readonly string[];
  online: boolean;
}

/** What the microphone is hearing right now. */
export function VoiceStatusPanel({ listening, interim, interimNames, online }: VoiceStatusPanelProps) {
  const t = useStrings();
  const { palette } = useAppTheme();
  if (!listening) return null;

  return (
    <View
      className="mb-4 flex-row items-center gap-2 rounded-xl border px-3 py-2.5"
      style={{ borderColor: `${palette.primary}44`, backgroundColor: `${palette.primary}0F` }}
    >
      <ActivityIndicator size="small" color={palette.primary} />
      <View className="min-w-0 flex-1">
        <AppText variant="caption" style={{ color: palette.primary }}>
          {t.voiceListening}
        </AppText>
        {interim ? (
          <AppText variant="caption" muted className="mt-0.5" numberOfLines={2}>
            {interim}
          </AppText>
        ) : null}
        {interimNames.length > 0 ? (
          <AppText variant="caption" muted className="mt-0.5" numberOfLines={1}>
            {`${t.quickAddInterim}: ${interimNames.join(' · ')}`}
          </AppText>
        ) : null}
        {online ? (
          <AppText variant="caption" muted className="mt-1">
            {t.voiceOnline}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}
