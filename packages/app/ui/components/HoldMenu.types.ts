import type { IconType } from '@tloncorp/ui';
import type { ReactNode } from 'react';
import type { ViewStyle } from 'react-native';

export interface HoldMenuItem {
  key: string;
  title: string;
  icon: IconType;
  /** The SF Symbol iOS shows in its native menu. */
  systemImage: string;
  onPress: () => void;
}

export interface HoldMenuProps {
  items: HoldMenuItem[];
  align: 'center' | 'end';
  /** Between what was held and the menu. */
  gap: number;
  menuWidth: number;
  /** What was held, drawn again over the dimmed screen. */
  renderLifted: () => ReactNode;
  /** Trims the lifted copy on each side. */
  liftedInset?: { horizontal: number; vertical: number };
  liftedRadius: number;
  style?: ViewStyle;
  children: (open: (() => void) | undefined) => ReactNode;
}
