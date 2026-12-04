import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { View } from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';

type TabIconName = ComponentProps<typeof Ionicons>['name'];

const tabIcons: Record<string, { active: TabIconName; inactive: TabIconName }> = {
  home: { active: 'home', inactive: 'home-outline' },
  lists: { active: 'list', inactive: 'list-outline' },
  products: { active: 'basket', inactive: 'basket-outline' },
  expenses: { active: 'stats-chart', inactive: 'stats-chart-outline' },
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
  const language = useLanguage();
  const { palette } = useAppTheme();
  const direction = language === 'ar' ? 'rtl' : 'ltr';

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        lazy: true,
        tabBarActiveTintColor: palette.primary,
        tabBarInactiveTintColor: palette.textMuted,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: palette.surface,
          borderTopColor: palette.border,
          borderTopWidth: 1,
          paddingTop: 6,
          direction,
        },
        tabBarItemStyle: { alignItems: 'center', justifyContent: 'center' },
        tabBarLabelPosition: 'below-icon',
        tabBarIconStyle: { alignSelf: 'center', marginBottom: 2 },
        tabBarLabelStyle: { alignSelf: 'center', textAlign: 'center', fontSize: 11, fontWeight: '600' },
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
        name="settings"
        options={{
          title: t.settings,
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon name="settings" color={color} size={size} focused={focused} />
          ),
        }}
      />
    </Tabs>
  );
}
