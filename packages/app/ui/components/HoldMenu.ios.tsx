import { requireNativeViewManager } from 'expo-modules-core';
import { useCallback } from 'react';
import { type NativeSyntheticEvent, View, type ViewProps } from 'react-native';

import type { HoldMenuProps } from './HoldMenu.types';

export type { HoldMenuItem } from './HoldMenu.types';

interface NativeHoldMenuProps extends ViewProps {
  items: { key: string; title: string; systemImage: string }[];
  previewCornerRadius: number;
  onSelect: (event: NativeSyntheticEvent<{ key: string }>) => void;
}

const NativeHoldMenu =
  requireNativeViewManager<NativeHoldMenuProps>('TlonHoldMenu');

const noop = () => {};

/**
 * The system's context menu: a hold lifts what was held and opens the menu
 * beside it, in Liquid Glass where iOS has it.
 */
export function HoldMenu({
  items,
  liftedRadius,
  style,
  children,
}: HoldMenuProps) {
  const handleSelect = useCallback(
    (event: NativeSyntheticEvent<{ key: string }>) => {
      items.find((item) => item.key === event.nativeEvent.key)?.onPress();
    },
    [items]
  );
  if (items.length === 0) {
    return <View style={style}>{children(undefined)}</View>;
  }
  return (
    <NativeHoldMenu
      style={style}
      items={items.map(({ key, title, systemImage }) => ({
        key,
        title,
        systemImage,
      }))}
      previewCornerRadius={liftedRadius}
      onSelect={handleSelect}
    >
      {/* The menu opens itself; a hold only has to keep the press from
          ending as a tap. */}
      {children(noop)}
    </NativeHoldMenu>
  );
}
