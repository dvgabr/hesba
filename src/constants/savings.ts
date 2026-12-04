import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

import { COLORS } from '@/theme';
import type { SavingsKind } from '@/types';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Shared icon and accent for each savings type, used by the list and the form. */
export const SAVINGS_KIND_META: Record<SavingsKind, { icon: IconName; color: string }> = {
  cash: { icon: 'cash-outline', color: COLORS.emerald },
  money: { icon: 'card-outline', color: COLORS.blue },
  gold: { icon: 'diamond-outline', color: COLORS.golden },
};
