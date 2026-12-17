import { NavigationContext } from '@react-navigation/native';
import { useContext, useMemo } from 'react';
import { Platform, type ScrollViewProps } from 'react-native';

import {
  getNativeHeaderScrollOptions,
  nativeHeaderScrollResetOptions,
} from '../../navigation/nativeHeaderOptions';
import { useInstalledNavigationOptions } from '../../navigation/useInstalledNavigationOptions';
import { supportsLiquidGlass } from './GlassSurface';
import { useScreenHeaderPaused } from './ScreenHeader';

type ScreenScrollProps = Pick<
  ScrollViewProps,
  'contentInsetAdjustmentBehavior'
>;

interface UseScreenScrollPropsOptions {
  enabled?: boolean;
  bottomEdgeEffect?: 'hidden' | 'soft';
}

export function useScreenScrollProps({
  enabled = true,
  bottomEdgeEffect = 'hidden',
}: UseScreenScrollPropsOptions = {}): ScreenScrollProps {
  const navigation = useContext(NavigationContext);
  // Paused with the header, as when the workspace panel is over a chat: the
  // options stay with what holds the header, and this one leaving them
  // doesn't drop the screen below an opaque header.
  const paused = useScreenHeaderPaused();
  const options = useMemo(
    () =>
      getNativeHeaderScrollOptions({
        platform: Platform.OS,
        platformVersion: Platform.Version,
        liquidGlassAvailable: supportsLiquidGlass(),
        bottomEdgeEffect,
      }),
    [bottomEdgeEffect]
  );

  useInstalledNavigationOptions(
    navigation,
    options,
    enabled && Platform.OS === 'ios',
    nativeHeaderScrollResetOptions,
    paused
  );

  return {
    contentInsetAdjustmentBehavior:
      enabled && Platform.OS === 'ios' ? 'automatic' : undefined,
  };
}
