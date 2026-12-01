import { View } from 'react-native';

import { AppText } from './AppText';

interface DetailRowProps {
  label: string;
  value: string;
  emphasized?: boolean;
  className?: string;
}

export function DetailRow({ label, value, emphasized = false, className = '' }: DetailRowProps) {
  return (
    <View className={`flex-row items-start justify-between gap-4 ${className}`}>
      <AppText variant="caption" muted className="flex-1">
        {label}
      </AppText>
      <AppText variant="caption" className={`max-w-[60%] text-right ${emphasized ? 'font-semibold' : ''}`}>
        {value}
      </AppText>
    </View>
  );
}
