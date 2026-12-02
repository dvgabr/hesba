import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { View } from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage, useStrings } from '@/hooks/useStrings';

type TabIconName = ComponentProps<typeof Ionicons>['name'];

const tabIcons = {
  home: 'home-outline',
  lists: 'list-outline',
  products: 'basket-outline',
  expenses: 'stats-chart-outline',
  settings: 'settings-outline',
} as const satisfies Record<string, TabIconName>;

function TabIcon({
  name,
  color,
  size,
}: {
  name: TabIconName;
  color: unknown;
  size: number;
}) {
  const { palette } = useAppTheme();
  return (
    <View className="items-center justify-center">
      <Ionicons name={name} size={size} color={typeof color === 'string' ? color : palette.primary} />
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
        tabBarStyle: {
          backgroundColor: palette.surface,
          borderTopColor: palette.border,
          direction,
        },
        tabBarItemStyle: { alignItems: 'center', justifyContent: 'center' },
        tabBarLabelPosition: 'below-icon',
        tabBarIconStyle: { alignSelf: 'center' },
        tabBarLabelStyle: { alignSelf: 'center', textAlign: 'center' },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: t.home,
          tabBarIcon: ({ color, size }) => <TabIcon name={tabIcons.home} color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="lists"
        options={{
          title: t.shoppingLists,
          tabBarIcon: ({ color, size }) => <TabIcon name={tabIcons.lists} color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="products"
        options={{
          title: t.products,
          tabBarIcon: ({ color, size }) => <TabIcon name={tabIcons.products} color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="expenses"
        options={{
          title: t.expenses,
          tabBarIcon: ({ color, size }) => <TabIcon name={tabIcons.expenses} color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t.settings,
          tabBarIcon: ({ color, size }) => <TabIcon name={tabIcons.settings} color={color} size={size} />,
        }}
      />

      {/* Detail stacks stay inside the tabs navigator so the bar is always visible. */}
      <Tabs.Screen name="list" options={{ href: null }} />
      <Tabs.Screen name="product" options={{ href: null }} />
      <Tabs.Screen name="categories" options={{ href: null }} />
    </Tabs>
  );
}
