import React from 'react';
import { Text } from 'react-native';

export type IconName =
  | 'sparkles'
  | 'newspaper'
  | 'bookmark'
  | 'bookmark-outline'
  | 'options'
  | 'sync'
  | 'search'
  | 'close'
  | 'open'
  | 'add'
  | 'checkmark'
  | 'bell'
  | 'planet';

const ICON_MAP: Record<IconName, string> = {
  sparkles: '✨',
  newspaper: '📰',
  bookmark: '🔖',
  'bookmark-outline': '☆',
  options: '⚙️',
  sync: '🔄',
  search: '🔍',
  close: '✕',
  open: '↗',
  add: '＋',
  checkmark: '✓',
  bell: '🔔',
  planet: '🌐',
};

interface Props {
  name: IconName;
  size?: number;
  color?: string;
}

export function AppIcon({ name, size = 16, color }: Props) {
  return (
    <Text
      style={{
        fontSize: size,
        lineHeight: Math.round(size * 1.25),
        color: color || '#F8FAFC',
        textAlign: 'center',
      }}
    >
      {ICON_MAP[name] || '•'}
    </Text>
  );
}
