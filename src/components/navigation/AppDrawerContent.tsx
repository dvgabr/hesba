import type { ComponentProps } from 'react';

import { Ionicons } from '@expo/vector-icons';
import { router, usePathname, type Href } from 'expo-router';
import {
  DrawerContentScrollView,
  type DrawerContentComponentProps,
} from 'expo-router/drawer';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/common/AppText';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings, useIsRtl } from '@/hooks/useStrings';
import { useZakatStrings } from '@/features/zakat/useZakatStrings';
import { useSessionStore } from '@/store/session';
import { isDrawerPathActive } from '@/utils/drawer';

type IconName = ComponentProps<typeof Ionicons>['name'];

interface DrawerLink {
  href: Href;
  label: string;
  icon: IconName;
  testID: string;
  /** Tab roots stay highlighted while one of their detail screens is open. */
  tabRoot?: boolean;
  /** Only highlight when the path matches exactly. */
  exact?: boolean;
}

function DrawerLinkRow({
  link,
  active,
  onPress,
}: {
  link: DrawerLink;
  active: boolean;
  onPress: () => void;
}) {
  const { palette } = useAppTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      testID={link.testID}
      onPress={onPress}
      className="mx-3 flex-row items-center gap-3 rounded-xl px-3 py-2.5 active:opacity-70"
      style={active ? { backgroundColor: `${palette.primary}14` } : undefined}
    >
      <Ionicons
        name={link.icon}
        size={20}
        color={active ? palette.primary : palette.textMuted}
      />
      <AppText
        variant="body"
        numberOfLines={1}
        style={active ? { color: palette.primary, fontWeight: '600' } : undefined}
        className="min-w-0 flex-1"
      >
        {link.label}
      </AppText>
      {active ? <Ionicons name="ellipse" size={6} color={palette.primary} /> : null}
    </Pressable>
  );
}

function SectionLabel({ children }: { children: string }) {
  return (
    <AppText variant="label" muted className="mb-1 mt-5 px-6">
      {children}
    </AppText>
  );
}

/**
 * Single navigation surface for every screen in the app. Main sections route
 * through the bottom tabs; one-off screens are shortcuts that push onto the
 * stack that owns them.
 */
export function AppDrawerContent(props: DrawerContentComponentProps) {
  const t = useStrings();
  const zt = useZakatStrings();
  const isRtl = useIsRtl();
  const { palette } = useAppTheme();
  const pathname = usePathname();
  const displayName = useSessionStore((state) => state.session.displayName);

  const mainLinks: DrawerLink[] = [
    { href: '/(tabs)/home', label: t.home, icon: 'home-outline', testID: 'drawer-home', tabRoot: true },
    {
      href: '/(tabs)/list',
      label: t.shoppingLists,
      icon: 'list-outline',
      testID: 'drawer-lists',
      tabRoot: true,
    },
    {
      href: '/(tabs)/quick-add',
      label: t.quickAdd,
      icon: 'flash-outline',
      testID: 'drawer-quick-add',
      tabRoot: true,
    },
    {
      href: '/(tabs)/product',
      label: t.products,
      icon: 'basket-outline',
      testID: 'drawer-products',
      tabRoot: true,
    },
    {
      href: '/(tabs)/expenses',
      label: t.expenses,
      icon: 'stats-chart-outline',
      testID: 'drawer-expenses',
      tabRoot: true,
    },
    {
      href: '/(tabs)/savings',
      label: t.savings,
      icon: 'wallet-outline',
      testID: 'drawer-savings',
      tabRoot: true,
    },
    {
      href: '/(tabs)/dues',
      label: t.dues,
      icon: 'swap-horizontal-outline',
      testID: 'drawer-dues',
      tabRoot: true,
    },
    {
      href: '/(tabs)/zakat',
      label: zt.zakat,
      icon: 'moon-outline',
      testID: 'drawer-zakat',
      tabRoot: true,
    },
    {
      href: '/(tabs)/settings',
      label: t.settings,
      icon: 'settings-outline',
      testID: 'drawer-settings',
      tabRoot: true,
    },
  ];

  const shortcutLinks: DrawerLink[] = [
    {
      href: '/list/create',
      label: t.createList,
      icon: 'add-circle-outline',
      testID: 'drawer-create-list',
      exact: true,
    },
    {
      href: '/product/create',
      label: t.createProduct,
      icon: 'pricetag-outline',
      testID: 'drawer-create-product',
      exact: true,
    },
    {
      href: '/savings/form',
      label: t.addSaving,
      icon: 'cash-outline',
      testID: 'drawer-add-saving',
      exact: true,
    },
    {
      href: '/dues/form',
      label: t.addDue,
      icon: 'document-text-outline',
      testID: 'drawer-add-due',
      exact: true,
    },
    {
      href: '/(tabs)/zakat/entry-form',
      label: zt.addAsset,
      icon: 'wallet-outline',
      testID: 'drawer-add-zakat-asset',
      exact: true,
    },
    {
      href: '/(tabs)/settings/categories',
      label: t.manageCategories,
      icon: 'grid-outline',
      testID: 'drawer-categories',
      exact: true,
    },
  ];

  const aboutLinks: DrawerLink[] = [
    {
      href: '/privacy',
      label: t.privacy,
      icon: 'shield-checkmark-outline',
      testID: 'drawer-privacy',
      exact: true,
    },
    {
      href: '/about',
      label: t.aboutUs,
      icon: 'information-circle-outline',
      testID: 'drawer-about',
      exact: true,
    },
    {
      href: '/contact',
      label: t.contactUs,
      icon: 'chatbubble-ellipses-outline',
      testID: 'drawer-contact',
      exact: true,
    },
  ];

  const navigate = (link: DrawerLink) => {
    props.navigation.closeDrawer();
    if (link.tabRoot) {
      router.navigate(link.href);
      return;
    }
    router.push(link.href);
  };

  return (
    <DrawerContentScrollView {...props} contentContainerStyle={{ paddingBottom: 24 }}>
      <View className="flex-row items-center gap-3 px-5 pb-3 pt-2">
        <View
          className="h-11 w-11 items-center justify-center rounded-2xl"
          style={{ backgroundColor: `${palette.primary}18` }}
        >
          <Ionicons name="wallet" size={22} color={palette.primary} />
        </View>
        <View className="min-w-0 flex-1">
          <AppText variant="heading" numberOfLines={1}>
            {t.appName}
          </AppText>
          <AppText variant="caption" muted numberOfLines={1}>
            {t.tagline}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.closeMenu}
          testID="drawer-close"
          hitSlop={8}
          onPress={() => props.navigation.closeDrawer()}
          className="h-9 w-9 items-center justify-center rounded-full active:opacity-70"
          style={{ backgroundColor: `${palette.textMuted}14` }}
        >
          <Ionicons name="close" size={18} color={palette.textMuted} />
        </Pressable>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.profile}
        testID="drawer-profile"
        onPress={() => {
          props.navigation.closeDrawer();
          router.navigate('/(tabs)/settings');
        }}
        className="mx-5 my-2 flex-row items-center gap-3 rounded-2xl px-3 py-2.5 active:opacity-70"
        style={{ backgroundColor: `${palette.primary}0D`, borderColor: palette.border, borderWidth: 1 }}
      >
        <Ionicons name="person-circle-outline" size={24} color={palette.primary} />
        <View className="min-w-0 flex-1">
          <AppText variant="caption" muted numberOfLines={1}>
            {t.profile}
          </AppText>
          <AppText variant="body" numberOfLines={1}>
            {displayName.trim() || t.tagline}
          </AppText>
        </View>
        <Ionicons
          name={isRtl ? 'chevron-back' : 'chevron-forward'}
          size={16}
          color={palette.textMuted}
        />
      </Pressable>

      <SectionLabel>{t.overview}</SectionLabel>
      {mainLinks.map((link) => (
        <DrawerLinkRow
          key={link.testID}
          link={link}
          active={isDrawerPathActive(pathname, link.href, {
            exact: link.exact,
            tabRoot: link.tabRoot,
          })}
          onPress={() => navigate(link)}
        />
      ))}

      <SectionLabel>{t.quickActions}</SectionLabel>
      {shortcutLinks.map((link) => (
        <DrawerLinkRow
          key={link.testID}
          link={link}
          active={isDrawerPathActive(pathname, link.href, {
            exact: link.exact,
            tabRoot: link.tabRoot,
          })}
          onPress={() => navigate(link)}
        />
      ))}

      <SectionLabel>{t.aboutGroup}</SectionLabel>
      {aboutLinks.map((link) => (
        <DrawerLinkRow
          key={link.testID}
          link={link}
          active={isDrawerPathActive(pathname, link.href, {
            exact: link.exact,
            tabRoot: link.tabRoot,
          })}
          onPress={() => navigate(link)}
        />
      ))}
    </DrawerContentScrollView>
  );
}
