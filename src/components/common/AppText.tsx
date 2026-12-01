import { Text, type TextProps } from 'react-native';

import { useAppTheme } from '@/hooks/useAppTheme';
import { useLanguage } from '@/hooks/useStrings';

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
          writingDirection: rtl ? 'rtl' : 'ltr',
          textAlign: explicitAlignment ? undefined : rtl ? 'right' : 'left',
        },
        style,
      ]}
    />
  );
}
