import { Text, type TextProps } from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage } from '@/hooks/useStrings';
import { startTextAlign } from '@/utils/textAlign';

type Variant = 'display' | 'title' | 'heading' | 'body' | 'caption' | 'label';

interface AppTextProps extends TextProps {
  variant?: Variant;
  muted?: boolean;
  /** Brand-colored text for inline emphasis without a custom style. */
  accent?: boolean;
}

const variantClass: Record<Variant, string> = {
  display: 'text-[32px] font-bold leading-[38px] tracking-tight',
  title: 'text-[26px] font-bold leading-[32px] tracking-tight',
  heading: 'text-[17px] font-semibold leading-[23px]',
  body: 'text-[15px] leading-[22px]',
  caption: 'text-[13px] leading-[19px]',
  label: 'text-[11px] font-semibold uppercase tracking-[0.08em]',
};

export function AppText({
  variant = 'body',
  muted,
  accent,
  className,
  style,
  ...props
}: AppTextProps) {
  const { palette } = useAppTheme();
  const language = useLanguage();
  const color = accent ? palette.primary : muted ? palette.textMuted : palette.text;
  const explicitAlignment = /\btext-(left|center|right)\b/.test(className ?? '');
  const rtl = language === 'ar';

  return (
    <Text
      {...props}
      className={`${variantClass[variant]} ${className ?? ''}`}
      style={[
        {
          color,
          // `direction` mirrors the Yoga layout of this text node; the native
          // text pipeline mirrors `textAlign` when that direction is RTL.
          direction: rtl ? 'rtl' : 'ltr',
          writingDirection: rtl ? 'rtl' : 'ltr',
          textAlign: explicitAlignment ? undefined : startTextAlign(rtl),
        },
        style,
      ]}
    />
  );
}
