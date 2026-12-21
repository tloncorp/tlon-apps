import {
  type NavigationProp,
  NavigationRouteContext,
  type ParamListBase,
} from '@react-navigation/native';
import { useContext, useId, useLayoutEffect } from 'react';

import {
  useNativeHeaderHostContext,
  useNativeHeaderPaused,
} from './nativeHeaderContext';

/**
 * Installs screen-owned options on the route that owns the native header.
 * While `paused`, whatever else installed options keeps them; they go back in
 * when it ends.
 *
 * Inside a screen with a native header host, the options are declared to the
 * host instead, which installs what the parts in front ask for; `resetOptions`
 * isn't used there, since the host keeps what is showing until another part
 * says otherwise.
 */
export function useInstalledNavigationOptions(
  navigation: NavigationProp<ParamListBase> | undefined,
  options: object,
  enabled = true,
  resetOptions?: object,
  paused = false
) {
  const host = useNativeHeaderHostContext();
  const isPaused = useNativeHeaderPaused() || paused;
  const declarationId = useId();
  const routeKey = useContext(NavigationRouteContext)?.key;
  const isTabScreen = navigation?.getState().type === 'tab';
  // Top-level tabs share the root stack's navigation bar with pushed screens.
  // Installing on the parent keeps one native header alive for the transition.
  const optionsNavigation = isTabScreen ? navigation?.getParent() : navigation;

  useLayoutEffect(() => {
    if (!host) {
      return;
    }
    if (!enabled) {
      host.withdraw(declarationId);
      return;
    }
    host.declare(declarationId, options, isPaused);
  }, [declarationId, enabled, host, isPaused, options]);

  useLayoutEffect(
    () => () => host?.withdraw(declarationId),
    [declarationId, host]
  );

  useLayoutEffect(() => {
    if (host || !enabled || isPaused || !optionsNavigation) {
      return;
    }

    const installOptions = () => optionsNavigation.setOptions(options);
    // Check the selected tab rather than `isFocused()`, which is false while a
    // pushed screen covers the tabs. Tabs that mount there (a reset straight
    // into a channel) would otherwise leave the header on its route name
    // until the user comes back.
    const isSelectedTab = () => {
      const state = navigation?.getState();
      return state?.routes[state.index]?.key === routeKey;
    };
    if (!isTabScreen || isSelectedTab()) {
      installOptions();
    }

    // Native tabs remain mounted after their first visit, so restore each
    // tab's options when it becomes active instead of letting a stale tab win.
    if (isTabScreen && navigation) {
      return navigation.addListener('focus', installOptions);
    }
  }, [
    enabled,
    host,
    isPaused,
    isTabScreen,
    navigation,
    options,
    optionsNavigation,
    routeKey,
  ]);

  useLayoutEffect(() => {
    if (
      host ||
      !enabled ||
      !navigation ||
      !optionsNavigation ||
      !resetOptions
    ) {
      return;
    }

    let routeIsBeingRemoved = false;
    const unsubscribeBeforeRemove = navigation.addListener(
      'beforeRemove',
      () => {
        routeIsBeingRemoved = true;
      }
    );

    return () => {
      unsubscribeBeforeRemove();

      // Route options disappear with the route. Resetting them while native
      // stack is animating that route away makes the outgoing header jump.
      if (
        !routeIsBeingRemoved &&
        (navigation.isFocused == null || navigation.isFocused())
      ) {
        optionsNavigation.setOptions(resetOptions);
      }
    };
  }, [enabled, host, navigation, optionsNavigation, resetOptions]);
}
