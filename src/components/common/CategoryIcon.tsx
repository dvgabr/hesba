import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { View } from 'react-native';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

/** Stable icon keys map to Material Community Icons so custom categories stay portable. */
const iconNames: Record<string, IconName> = {
  basket: 'basket-outline',
  cart: 'cart-outline',
  carrot: 'carrot',
  apple: 'apple',
  beef: 'food-drumstick-outline',
  milk: 'bottle-soda-outline',
  croissant: 'bread-slice-outline',
  pill: 'pill',
  home: 'home-outline',
  receipt: 'receipt-text-outline',
  fuel: 'gas-station',
  utensils: 'silverware-fork-knife',
  shirt: 'tshirt-crew-outline',
  sparkles: 'creation',
  coffee: 'coffee-outline',
  gift: 'gift-outline',
  book: 'book-open-page-variant-outline',
  paw: 'paw',
  car: 'car-sports',
  'dots-horizontal': 'dots-horizontal',
};

export function CategoryIcon({
  icon,
  color,
  size = 40,
}: {
  icon: string;
  color: string;
  size?: number;
}) {
  return (
    <View
      className="items-center justify-center rounded-xl"
      style={{ width: size, height: size, backgroundColor: `${color}22` }}
    >
      <MaterialCommunityIcons
        name={iconNames[icon] ?? 'dots-horizontal'}
        size={Math.round(size * 0.52)}
        color={color}
      />
    </View>
  );
}
