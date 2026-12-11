import { NavigationContext } from '@react-navigation/native';
import * as React from 'react';

// Whether this list's screen is the one in front. Without a navigator (a
// fixture), it always is.
export function useIsScreenFocused() {
  const navigation = React.useContext(NavigationContext);
  const subscribe = React.useCallback(
    (onStoreChange: () => void) => {
      if (!navigation) {
        return () => {};
      }
      const offFocus = navigation.addListener('focus', onStoreChange);
      const offBlur = navigation.addListener('blur', onStoreChange);
      return () => {
        offFocus();
        offBlur();
      };
    },
    [navigation]
  );
  const getSnapshot = React.useCallback(
    () => navigation?.isFocused() ?? true,
    [navigation]
  );
  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
