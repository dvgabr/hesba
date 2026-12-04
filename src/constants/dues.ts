import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

import { COLORS } from '@/theme';
import type { DueCategory, DueType } from '@/types';

type IconName = ComponentProps<typeof Ionicons>['name'];

export const DUE_TYPE_META: Record<DueType, { icon: IconName; color: string }> = {
  payable: { icon: 'arrow-up-circle-outline', color: COLORS.red },
  receivable: { icon: 'arrow-down-circle-outline', color: COLORS.emerald },
};

export const DUE_CATEGORY_META: Record<DueCategory, { icon: IconName; color: string }> = {
  debt: { icon: 'cash-outline', color: COLORS.blue },
  installment: { icon: 'calendar-outline', color: COLORS.amber },
  other: { icon: 'ellipsis-horizontal-outline', color: COLORS.blueGray },
};
