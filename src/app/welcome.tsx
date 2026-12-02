import { useEffect } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { AppText, Card, PrimaryButton, Screen, TextField } from '@/components/common';
import { useStrings } from '@/hooks/useStrings';
import { useSessionStore } from '@/store/session';
import { displayNameSchema } from '@/utils/validation';

const nameSchema = z.object({ displayName: displayNameSchema });
type NameValues = z.infer<typeof nameSchema>;

export default function WelcomeScreen() {
  const t = useStrings();
  const displayName = useSessionStore((state) => state.session.displayName);
  const setDisplayName = useSessionStore((state) => state.setDisplayName);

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

  const save = (values: NameValues) => {
    setDisplayName(values.displayName.trim());
    router.replace('/(tabs)/home');
  };

  return (
    <Screen>
      <AppText variant="title" className="mt-10">
        {t.welcome}
      </AppText>
      <Card className="mt-10">
        <TextField
          label={t.yourName}
          placeholder={t.yourName}
          value={value}
          onChangeText={(text) => form.setValue('displayName', text)}
          onBlur={() => void form.trigger('displayName')}
          error={form.formState.errors.displayName?.message}
          testID="display-name-input"
        />
        <AppText variant="caption" muted className="mb-5">
          {t.nameHint}
        </AppText>
        <PrimaryButton
          label={t.continue}
          onPress={form.handleSubmit(save)}
          testID="save-name-button"
        />
      </Card>
    </Screen>
  );
}
