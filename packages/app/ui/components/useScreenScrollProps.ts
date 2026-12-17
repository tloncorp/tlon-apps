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
  /**
   * While not enabled, install the opaque header this screen has instead of
   * leaving what another part of it installed before, as when a notes channel
   * replaces a chat under the workspace panel.
   */
  opaqueWhenDisabled?: boolean;
}

export function useScreenScrollProps({
  enabled = true,
  bottomEdgeEffect = 'hidden',
  opaqueWhenDisabled = false,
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
    enabled ? options : nativeHeaderScrollResetOptions,
    (enabled || opaqueWhenDisabled) && Platform.OS === 'ios',
    nativeHeaderScrollResetOptions,
    paused
  );

  return {
    contentInsetAdjustmentBehavior:
      enabled && Platform.OS === 'ios' ? 'automatic' : undefined,
  };
}
