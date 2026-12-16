import { NavigationContext } from '@react-navigation/native';
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import {
  type ReactNode,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Platform } from 'react-native';
import { useTheme } from 'tamagui';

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
import {
  NativeHeaderTitle,
  type NativeHeaderTitleStore,
  createNativeHeaderTitleStore,
} from './nativeTitle';

const hiddenNativeHeaderOptions: NativeStackNavigationOptions = {
  headerShown: false,
};

interface ScreenTitle {
  key: string;
  store: NativeHeaderTitleStore;
}

const screenTitles = new WeakMap<object, ScreenTitle>();

/**
 * One title renderer per screen. Headers on the same screen take turns with
 * the native header (a chat and the workspace panel pulled over it); sharing
 * the renderer lets React keep what their titles have in common, such as the
 * group avatar, instead of remounting it at each handoff.
 */
function useScreenTitle(
  navigation: object | null | undefined,
  initialTitle: ReactNode
): ScreenTitle {
  const key = useId();
  const [own] = useState(() => ({
    key,
    store: createNativeHeaderTitleStore(initialTitle),
  }));
  if (!navigation) {
    return own;
  }
  const shared = screenTitles.get(navigation);
  if (shared) {
    return shared;
  }
  screenTitles.set(navigation, own);
  return own;
}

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
  const { key: titleOwnerKey, store: titleStore } = useScreenTitle(
    navigation,
    titleElement
  );
  const leftActionsRef = useRef<ScreenHeaderAction[]>([]);
  const rightActionsRef = useRef<ScreenHeaderAction[]>([]);

  useLayoutEffect(() => {
    leftActionsRef.current = left;
    rightActionsRef.current = right;
    // A paused header has handed the shared title to another.
    if (!paused) {
      titleStore.set(titleElement);
    }
  }, [left, right, paused, titleElement, titleStore]);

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
