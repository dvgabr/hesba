import type { ReactNode } from 'react';

import { View } from 'react-native';

import { AppText, Card, IconBadge, type IoniconName } from '@/components/common';

interface ProductFormSectionProps {
  title: string;
  icon: IoniconName;
  children: ReactNode;
  className?: string;
  testID?: string;
}

/** One grouped block of the product form, with a consistent heading and spacing. */
export function ProductFormSection({
  title,
  icon,
  children,
  className = 'mb-4',
  testID,
}: ProductFormSectionProps) {
  return (
    <Card className={className} testID={testID}>
      <View className="mb-3 flex-row items-center gap-2.5">
        <IconBadge icon={icon} size="sm" />
        <AppText variant="heading" className="min-w-0 flex-1 text-[15px]">
          {title}
        </AppText>
      </View>
      {children}
    </Card>
  );
}
