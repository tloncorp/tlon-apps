import { NavigationContext } from '@react-navigation/native';
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import {
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Platform } from 'react-native';
import { useTheme } from 'tamagui';

import {
  useNativeHeaderHostContext,
  useNativeHeaderPaused,
} from '../../../navigation/nativeHeaderContext';
import { useInstalledNavigationOptions } from '../../../navigation/useInstalledNavigationOptions';
import {
  type ScreenHeaderAction,
  type ScreenHeaderActionPresentation,
  type UseNativeHeaderOptions,
  getScreenHeaderActionPresentation,
} from './actions';
import {
  buildNativeHeaderActionOptions,
  resolveNativeHeaderColor,
} from './nativeActions';
import { NativeHeaderTitle, createNativeHeaderTitleStore } from './nativeTitle';

const hiddenNativeHeaderOptions: NativeStackNavigationOptions = {
  headerShown: false,
};

export function useNativeHeader({
  enabled,
  paused = false,
  title,
  titleElement,
  usesCustomTitle,
  backgroundColor,
  left,
  right,
}: UseNativeHeaderOptions) {
  const navigation = useContext(NavigationContext);
  const theme = useTheme();
  // Under a host, the screen's one title renderer, so its parts' titles share
  // what they have in common as the header passes between them.
  const host = useNativeHeaderHostContext();
  const isPaused = useNativeHeaderPaused() || paused;
  const ownTitleKey = useId();
  const [ownTitleStore] = useState(() =>
    createNativeHeaderTitleStore(titleElement)
  );
  const titleOwnerKey = host?.title.key ?? ownTitleKey;
  const titleStore = host?.title.store ?? ownTitleStore;
  const leftActionsRef = useRef<ScreenHeaderAction[]>([]);
  const rightActionsRef = useRef<ScreenHeaderAction[]>([]);

  useLayoutEffect(() => {
    leftActionsRef.current = left;
    rightActionsRef.current = right;
    if (!isPaused) {
      titleStore.set(titleElement);
    }
  }, [isPaused, left, right, titleElement, titleStore]);

  const shouldUseNativeHeader =
    enabled && Platform.OS !== 'web' && navigation != null;
  // Keep this renderer mounted while its store reconciles title updates, but
  // remount when a different screen installs its store into the shared header.
  const resolvedBackgroundColor = resolveNativeHeaderColor(
    backgroundColor,
    theme
  );
  const actionPresentation = JSON.stringify({
    left: getScreenHeaderActionPresentation(left, (color) =>
      resolveNativeHeaderColor(color, theme)
    ),
    right: getScreenHeaderActionPresentation(right, (color) =>
      resolveNativeHeaderColor(color, theme)
    ),
  });

  const options = useMemo<NativeStackNavigationOptions>(() => {
    const presentation = JSON.parse(actionPresentation) as {
      left: ScreenHeaderActionPresentation[];
      right: ScreenHeaderActionPresentation[];
    };

    return {
      headerShown: true,
      headerStyle: resolvedBackgroundColor
        ? { backgroundColor: resolvedBackgroundColor }
        : undefined,
      headerTitle: usesCustomTitle
        ? () => <NativeHeaderTitle key={titleOwnerKey} store={titleStore} />
        : undefined,
      title,
      ...buildNativeHeaderActionOptions({
        side: 'left',
        presentation: presentation.left,
        actionsRef: leftActionsRef,
      }),
      ...buildNativeHeaderActionOptions({
        side: 'right',
        presentation: presentation.right,
        actionsRef: rightActionsRef,
      }),
    } as NativeStackNavigationOptions;
  }, [
    actionPresentation,
    resolvedBackgroundColor,
    title,
    titleOwnerKey,
    titleStore,
    usesCustomTitle,
  ]);

  useInstalledNavigationOptions(
    navigation,
    options,
    shouldUseNativeHeader,
    hiddenNativeHeaderOptions,
    paused
  );

  return shouldUseNativeHeader;
}
