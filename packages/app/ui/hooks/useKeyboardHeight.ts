import { useKeyboardState } from 'react-native-keyboard-controller';

/**
 * Returns the current on-screen keyboard height in px (0 when hidden).
 *
 * Uses the same source as the native composer, including on initial mount.
 * Keyboard Controller's web bindings return 0.
 */
export function useKeyboardHeight(subscribe = true) {
  // useKeyboardState keeps its first selector; a constant result makes
  // keyboard events no-op state updates, so nothing re-renders.
  return useKeyboardState((state) =>
    subscribe && state.isVisible ? state.height : 0
  );
}
