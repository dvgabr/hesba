import { router } from 'expo-router';
import { AppText, PrimaryButton, Screen } from '@/components/common';
import { useStrings } from '@/hooks/useStrings';

export default function NotFoundScreen() {
  const t = useStrings();
  return (
    <Screen>
      <AppText variant="heading">{t.somethingWrong}</AppText>
      <AppText muted className="mt-2">
        {t.setupRequired}
      </AppText>
      <PrimaryButton label={t.tryAgain} onPress={() => router.replace('/')} />
    </Screen>
  );
}
