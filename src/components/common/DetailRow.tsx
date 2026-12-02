import { View } from 'react-native';

import { AppText } from './AppText';
import { useIsRtl } from '@/hooks/useStrings';
import { endTextAlign } from '@/utils/textAlign';

interface DetailRowProps {
  label: string;
  value: string;
  emphasized?: boolean;
  className?: string;
}

export function DetailRow({ label, value, emphasized = false, className = '' }: DetailRowProps) {
  const isRtl = useIsRtl();

  return (
    <View className={`flex-row items-start justify-between gap-4 ${className}`}>
      <AppText variant="caption" muted className="flex-1">
        {label}
      </AppText>
      {/* The value sits on the row's trailing side, so it aligns away from the
          label: right in LTR, left in RTL. */}
      <AppText
        variant="caption"
        className={`max-w-[60%] ${emphasized ? 'font-semibold' : ''}`}
        style={{ textAlign: endTextAlign(isRtl) }}
      >
        {value}
      </AppText>
    </View>
  );
}
