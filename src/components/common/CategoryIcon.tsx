import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { View } from 'react-native';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

/** Stable icon keys map to Material Community Icons so custom categories stay portable. */
const iconNames: Record<string, IconName> = {
  basket: 'basket-outline',
  cart: 'cart-outline',
  storefront: 'storefront-outline',
  carrot: 'carrot',
  apple: 'apple',
  watermelon: 'fruit-watermelon',
  beef: 'food-drumstick-outline',
  milk: 'bottle-soda-outline',
  egg: 'egg-outline',
  cheese: 'cheese',
  croissant: 'bread-slice-outline',
  fish: 'fish',
  candy: 'candy',
  cake: 'cake-variant-outline',
  coffee: 'coffee-outline',
  utensils: 'silverware-fork-knife',
  home: 'home-outline',
  sofa: 'sofa-outline',
  bed: 'bed-outline',
  lamp: 'lamp-outline',
  fridge: 'fridge-outline',
  microwave: 'microwave',
  'washing-machine': 'washing-machine',
  broom: 'broom',
  'spray-bottle': 'spray-bottle',
  trash: 'delete-outline',
  recycle: 'recycle',
  tools: 'tools',
  package: 'package-variant-closed',
  fan: 'fan',
  pill: 'pill',
  'medical-bag': 'medical-bag',
  bandage: 'bandage',
  toothbrush: 'toothbrush',
  'hand-wash': 'hand-wash-outline',
  sparkles: 'creation',
  shirt: 'tshirt-crew-outline',
  shoe: 'shoe-sneaker',
  dumbbell: 'dumbbell',
  heart: 'heart-outline',
  receipt: 'receipt-text-outline',
  cash: 'cash',
  'credit-card': 'credit-card-outline',
  wallet: 'wallet-outline',
  'piggy-bank': 'piggy-bank-outline',
  'chart-line': 'chart-line',
  briefcase: 'briefcase-outline',
  'baby-bottle': 'baby-bottle-outline',
  paw: 'paw',
  gift: 'gift-outline',
  book: 'book-open-page-variant-outline',
  school: 'school-outline',
  laptop: 'laptop',
  cellphone: 'cellphone',
  gamepad: 'gamepad-variant-outline',
  music: 'music-note',
  movie: 'movie-open-outline',
  flower: 'flower-outline',
  tree: 'tree-outline',
  leaf: 'leaf',
  car: 'car-sports',
  motorbike: 'motorbike',
  bike: 'bike',
  bus: 'bus',
  airplane: 'airplane',
  fuel: 'gas-station',
  umbrella: 'umbrella-outline',
  wifi: 'wifi',
  star: 'star-outline',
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
