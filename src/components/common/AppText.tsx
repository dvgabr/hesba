import { Text, type TextProps } from 'react-native';
import { useAppTheme } from '@/hooks/useAppTheme';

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
  const color = muted ? palette.textMuted : palette.text;
  return (
    <Text
      {...props}
      className={`${variantClass[variant]} ${className ?? ''}`}
      style={[{ color }, style]}
    />
  );
}
