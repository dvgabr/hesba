import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';

import { useAppTheme } from '@/hooks/useAppTheme';
import { useStrings } from '@/hooks/useStrings';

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
  return <Ionicons name={name} size={size} color={typeof color === 'string' ? color : palette.primary} />;
}

export default function TabsLayout() {
  const t = useStrings();
  const { palette } = useAppTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: palette.primary,
        tabBarInactiveTintColor: palette.textMuted,
        tabBarStyle: { backgroundColor: palette.surface, borderTopColor: palette.border },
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

      {/* Detail stacks are hidden from the tab bar but keep it mounted while open. */}
      <Tabs.Screen name="list" options={{ href: null, headerShown: false }} />
      <Tabs.Screen name="product" options={{ href: null, headerShown: false }} />
      <Tabs.Screen name="categories" options={{ href: null, headerShown: false }} />
    </Tabs>
  );
}
