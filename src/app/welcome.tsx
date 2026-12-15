import { useEffect, useState } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useForm, useWatch } from 'react-hook-form';
import { View } from 'react-native';
import { z } from 'zod';

import { AppText, Card, PrimaryButton, Screen, TextField } from '@/components/common';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';
import { useFieldError } from '@/hooks/useFieldError';
import { useSessionStore } from '@/store/session';
import { displayNameSchema } from '@/utils/validation';

const nameSchema = z.object({ displayName: displayNameSchema });
type NameValues = z.infer<typeof nameSchema>;

export default function WelcomeScreen() {
  const t = useStrings();
  const fieldError = useFieldError();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const displayName = useSessionStore((state) => state.session.displayName);
  const setDisplayName = useSessionStore((state) => state.setDisplayName);
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<NameValues>({
    resolver: zodResolver(nameSchema),
    defaultValues: { displayName },
  });
  const value = useWatch({ control: form.control, name: 'displayName' }) ?? '';

  // The profile is read from AsyncStorage after the first render. If this
  // screen is already mounted when that finishes, adopt the saved name instead
  // of leaving the field empty.
  useEffect(() => {
    if (displayName) form.setValue('displayName', displayName);
  }, [displayName, form]);

  const save = async (values: NameValues) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      // Keep the loading state until the profile is durable so a double tap
      // cannot start the flow twice.
      await setDisplayName(values.displayName.trim());
    } catch {
      // The in-memory session is already updated; a storage failure must not
      // block the user from continuing.
    } finally {
      setSubmitting(false);
    }
    router.replace('/(tabs)/home');
  };

  return (
    <Screen>
      <View className="mt-14 items-center">
        <View
          className="h-20 w-20 items-center justify-center rounded-[26px]"
          style={{ backgroundColor: `${palette.primary}16` }}
        >
          <Ionicons name="wallet-outline" size={36} color={palette.primary} />
        </View>
        <AppText variant="label" accent className="mt-6">
          {t.appName}
        </AppText>
        <AppText variant="title" className="mt-2 text-center">
          {t.welcome}
        </AppText>
        <AppText variant="caption" muted className="mt-2 max-w-[300px] text-center">
          {t.welcomeSubtitle}
        </AppText>
      </View>

      <Card className="mt-8">
        <TextField
          label={t.yourName}
          placeholder={t.yourName}
          value={value}
          onChangeText={(text) => form.setValue('displayName', text)}
          onBlur={() => void form.trigger('displayName')}
          error={fieldError(form.formState.errors.displayName?.message)}
          hint={t.nameHint}
          icon="person-outline"
          autoFocus
          returnKeyType="done"
          onSubmitEditing={() => {
            void form.handleSubmit(save)();
          }}
          editable={!submitting}
          testID="display-name-input"
        />
        <PrimaryButton
          label={t.continue}
          icon={language === 'ar' ? 'arrow-back' : 'arrow-forward'}
          size="lg"
          loading={submitting}
          onPress={form.handleSubmit(save)}
          testID="save-name-button"
        />
      </Card>
    </Screen>
  );
}
