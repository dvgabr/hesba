import { Text, type TextProps } from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage } from '@/hooks/useStrings';
import { startTextAlign } from '@/utils/textAlign';

type Variant = 'title' | 'heading' | 'body' | 'caption';

interface AppTextProps extends TextProps {
  variant?: Variant;
  muted?: boolean;
}

const variantClass: Record<Variant, string> = {
  title: 'text-3xl font-bold',
  heading: 'text-xl font-semibold',
  body: 'text-base',
  caption: 'text-sm',
};

export function AppText({ variant = 'body', muted, className, style, ...props }: AppTextProps) {
  const { palette } = useAppTheme();
  const language = useLanguage();
  const color = muted ? palette.textMuted : palette.text;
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
