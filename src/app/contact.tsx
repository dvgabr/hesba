import { Ionicons } from '@expo/vector-icons';
import { Linking, Pressable, View } from 'react-native';

import { AppText, BackToHomeButton, Card, Screen, ScreenHeader } from '@/components/common';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';
import { COLORS } from '@/theme';

const WHATSAPP_URL = 'https://wa.me/201120223494';
const PHONE_URL = 'tel:+201120223494';
const EMAIL_URL = 'mailto:ahmdgabrr@gmail.com';
const LINKEDIN_URL = 'https://www.linkedin.com/in/dvgabr';

export default function ContactScreen() {
  const t = useStrings();
  const { palette } = useAppTheme();

  const contacts = [
    {
      key: 'whatsapp',
      label: t.whatsapp,
      value: '+20 112 022 3494',
      icon: 'logo-whatsapp' as const,
      color: '#25D366',
      url: WHATSAPP_URL,
      testID: 'contact-whatsapp',
    },
    {
      key: 'call',
      label: t.callUs,
      value: '+20 112 022 3494',
      icon: 'call-outline' as const,
      color: COLORS.blue,
      url: PHONE_URL,
      testID: 'contact-call',
    },
    {
      key: 'email',
      label: t.emailUs,
      value: 'ahmdgabrr@gmail.com',
      icon: 'mail-outline' as const,
      color: COLORS.amber,
      url: EMAIL_URL,
      testID: 'contact-email',
    },
    {
      key: 'linkedin',
      label: t.linkedin,
      value: 'linkedin.com/in/dvgabr',
      icon: 'logo-linkedin' as const,
      color: '#0A66C2',
      url: LINKEDIN_URL,
      testID: 'contact-linkedin',
    },
  ];

  const open = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      // The device may not have a handler for this URL scheme.
    }
  };

  return (
    <Screen testID="contact-screen">
      <BackToHomeButton returnTo="/(tabs)/settings" />
      <ScreenHeader title={t.contactUs} subtitle={t.contactUsHint} eyebrow={t.settings} />

      <Card className="mb-4" tint={palette.primary}>
        <View className="flex-row items-start gap-3">
          <View
            className="h-11 w-11 items-center justify-center rounded-2xl"
            style={{ backgroundColor: `${palette.primary}14` }}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={22} color={palette.primary} />
          </View>
          <View className="min-w-0 flex-1">
            <AppText variant="heading" className="text-[16px]">
              {t.contactUs}
            </AppText>
            <AppText variant="body" muted className="mt-1 text-[13px] leading-5">
              {t.contactUsHint}
            </AppText>
          </View>
        </View>
      </Card>

      <Card className="mb-4" padded={false}>
        {contacts.map((contact, index) => (
          <View key={contact.key}>
            {index > 0 ? <View className="mx-4 h-px" style={{ backgroundColor: palette.border }} /> : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={contact.label}
              onPress={() => void open(contact.url)}
              className="flex-row items-center gap-3 px-4 py-3.5 active:opacity-70"
              testID={contact.testID}
            >
              <View
                className="h-10 w-10 items-center justify-center rounded-xl"
                style={{ backgroundColor: `${contact.color}18` }}
              >
                <Ionicons name={contact.icon} size={20} color={contact.color} />
              </View>
              <View className="min-w-0 flex-1">
                <AppText variant="heading" className="text-[14px]">
                  {contact.label}
                </AppText>
                <AppText variant="caption" muted className="mt-0.5 text-[12px]" numberOfLines={1}>
                  {contact.value}
                </AppText>
              </View>
              <Ionicons name="open-outline" size={16} color={palette.textMuted} />
            </Pressable>
          </View>
        ))}
      </Card>
    </Screen>
  );
}
