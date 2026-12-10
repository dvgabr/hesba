import { Ionicons } from '@expo/vector-icons';
import { Tabs, usePathname } from 'expo-router';
import type { ComponentProps } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { QuickAddFab } from '@/components/navigation/QuickAddFab';
import { useZakatStrings } from '@/features/zakat/useZakatStrings';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';

type TabIconName = ComponentProps<typeof Ionicons>['name'];

const tabIcons: Record<string, { active: TabIconName; inactive: TabIconName }> = {
  home: { active: 'home', inactive: 'home-outline' },
  lists: { active: 'list', inactive: 'list-outline' },
  products: { active: 'basket', inactive: 'basket-outline' },
  expenses: { active: 'stats-chart', inactive: 'stats-chart-outline' },
  savings: { active: 'wallet', inactive: 'wallet-outline' },
  dues: { active: 'swap-horizontal', inactive: 'swap-horizontal-outline' },
  settings: { active: 'settings', inactive: 'settings-outline' },
};

function TabIcon({
  name,
  color,
  size,
  focused,
}: {
  name: keyof typeof tabIcons;
  color: unknown;
  size: number;
  focused: boolean;
}) {
  const { palette } = useAppTheme();
  const tint = typeof color === 'string' ? color : palette.primary;
  const icons = tabIcons[name] ?? tabIcons.home!;

  return (
    <View
      className="items-center justify-center rounded-full"
      style={{
        width: 46,
        height: 28,
        backgroundColor: focused ? `${palette.primary}18` : 'transparent',
      }}
    >
      <Ionicons
        name={focused ? icons.active : icons.inactive}
        size={focused ? size - 1 : size}
        color={tint}
      />
    </View>
  );
}

export default function TabsLayout() {
  const t = useStrings();
  const zt = useZakatStrings();
  const language = useLanguage();
  const { palette } = useAppTheme();
  const insets = useSafeAreaInsets();
  const direction = language === 'ar' ? 'rtl' : 'ltr';
  // Icon + label need ~50pt, and Arabic labels have descenders (ي, ج) that a
  // 56pt bar clips, so the bar keeps a little more room. The extra bottom
  // inset keeps it above the Android gesture/3-button bar and the iOS home
  // indicator.
  const tabBarHeight = 62 + insets.bottom;
  const segments = usePathname()
    .split('/')
    .filter((part) => part.length > 0 && !part.startsWith('('));
  // The floating action belongs to the main landing screens. Detail and form
  // screens already have their own bottom actions, so the button stays out of
  // their way.
  const showQuickAddFab =
    segments.length === 1 &&
    ['home', 'list', 'product', 'expenses', 'savings'].includes(segments[0] ?? '');

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          lazy: true,
          tabBarActiveTintColor: palette.primary,
          tabBarInactiveTintColor: palette.textMuted,
          tabBarHideOnKeyboard: true,
          tabBarAllowFontScaling: false,
          tabBarStyle: {
            backgroundColor: palette.surface,
            borderTopColor: palette.border,
            borderTopWidth: 1,
            height: tabBarHeight,
            paddingTop: 6,
            paddingBottom: insets.bottom + 6,
            direction,
            elevation: 8,
            shadowColor: '#000000',
            shadowOpacity: 0.06,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: -2 },
          },
          tabBarItemStyle: {
            alignItems: 'center',
            justifyContent: 'center',
            paddingVertical: 0,
          },
          tabBarLabelPosition: 'below-icon',
          tabBarIconStyle: { alignSelf: 'center', marginBottom: 1 },
          tabBarLabelStyle: {
            alignSelf: 'center',
            textAlign: 'center',
            fontSize: 11,
            lineHeight: 14,
            fontWeight: '600',
            marginTop: 1,
            includeFontPadding: false,
          },
        }}
      >
        <Tabs.Screen
          name="home"
          options={{
            title: t.home,
            tabBarIcon: ({ color, size, focused }) => (
              <TabIcon name="home" color={color} size={size} focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="list"
          options={{
            title: t.shoppingLists,
            tabBarIcon: ({ color, size, focused }) => (
              <TabIcon name="lists" color={color} size={size} focused={focused} />
            ),
          }}
        />
        {/* Quick add is reached from the floating action and the drawer, so its
            tab button is hidden. It stays declared here so its URL resolves
            inside the tab navigator. */}
        <Tabs.Screen
          name="quick-add"
          options={{
            title: t.quickAdd,
            tabBarButton: () => null,
            tabBarItemStyle: { display: 'none' },
          }}
        />
        <Tabs.Screen
          name="product"
          options={{
            title: t.products,
            tabBarIcon: ({ color, size, focused }) => (
              <TabIcon name="products" color={color} size={size} focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="expenses"
          options={{
            title: t.expenses,
            tabBarIcon: ({ color, size, focused }) => (
              <TabIcon name="expenses" color={color} size={size} focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="savings"
          options={{
            title: t.savings,
            tabBarIcon: ({ color, size, focused }) => (
              <TabIcon name="savings" color={color} size={size} focused={focused} />
            ),
          }}
        />
        {/* Dues and Settings are reachable from the drawer, so their tab
            buttons are hidden. They must still be declared here: a route that is
            missing from this list is dropped from the navigator and its URLs
            fall back to Home. */}
        <Tabs.Screen
          name="dues"
          options={{
            title: t.dues,
            tabBarButton: () => null,
            tabBarItemStyle: { display: 'none' },
          }}
        />
        {/* Zakat lives in the drawer like dues and settings, so the five main
            tabs keep their full labels and touch targets. */}
        <Tabs.Screen
          name="zakat"
          options={{
            title: zt.zakat,
            tabBarButton: () => null,
            tabBarItemStyle: { display: 'none' },
          }}
        />
        <Tabs.Screen
          name="settings"
          options={{
            title: t.settings,
            tabBarButton: () => null,
            tabBarItemStyle: { display: 'none' },
          }}
        />
      </Tabs>
      {showQuickAddFab ? <QuickAddFab bottom={tabBarHeight + 14} /> : null}
    </View>
  );
}
