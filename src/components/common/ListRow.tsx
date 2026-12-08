import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from './AppText';
import { IconBadge, type IoniconName } from './IconBadge';
import { useAppTheme } from '@/hooks/useAppTheme';

interface ListRowProps {
  icon?: IoniconName;
  /** Accent for the leading badge and, for destructive rows, the label. */
  tint?: string;
  title: string;
  subtitle?: string;
  /** Small trailing value shown above the chevron, e.g. a count or status. */
  value?: string;
  right?: ReactNode;
  onPress?: () => void;
  /** Set false for rows that already provide their own trailing affordance. */
  showChevron?: boolean;
  destructive?: boolean;
  /** Draws the separator used between rows of the same group. */
  divided?: boolean;
  testID?: string;
}

/**
 * One tappable row inside a settings-style group. Rows are intentionally plain
 * so the parent `Card` owns the group surface, radius and separators.
 */
export function ListRow({
  icon,
  tint,
  title,
  subtitle,
  value,
  right,
  onPress,
  showChevron = true,
  destructive = false,
  divided = false,
  testID,
}: ListRowProps) {
  const { palette } = useAppTheme();
  const accent = destructive ? palette.danger : tint ?? palette.primary;

  const content = (
    <View
      className={`flex-row items-center gap-3 px-4 py-3.5 ${divided ? 'border-t' : ''}`}
      style={divided ? { borderTopColor: palette.border } : undefined}
    >
      {icon ? <IconBadge icon={icon} color={accent} size="md" /> : null}
      <View className="min-w-0 flex-1">
        <AppText
          variant="body"
          className="font-semibold"
          numberOfLines={1}
          style={destructive ? { color: accent } : undefined}
        >
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" muted className="mt-0.5 text-[12px]" numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {value ? (
        <AppText variant="caption" muted className="shrink-0 text-[12px]">
          {value}
        </AppText>
      ) : null}
      {right}
      {showChevron && onPress ? (
        <Ionicons name="chevron-forward" size={17} color={palette.textMuted} />
      ) : null}
    </View>
  );

  if (!onPress) {
    return <View testID={testID}>{content}</View>;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      testID={testID}
      className="active:opacity-70"
    >
      {content}
    </Pressable>
  );
}
