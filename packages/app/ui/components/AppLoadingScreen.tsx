import { useEffect, useLayoutEffect, useSyncExternalStore } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { View, useTheme } from 'tamagui';

import { BrushFlower } from './BrushFlower';
import { SatoFlower } from './SatoFlower';
import { LEAVE_MS, appLoading } from './appLoading';
import { BRUSH_FLOWER_TRACINGS } from './brushFlowerPaths';

// Shorter waits keep the splash's still flower.
const STILL_MS = 1200;
const TRACING_MS = 140;
// After launch there's no splash to carry on from, so don't flash the flower.
const SHOW_DELAY_MS = 150;

/**
 * Full-screen loading state for app launch and login. It holds the page blank
 * while `AppLoadingOverlay`, above the whole app, shows the flower.
 */
export function AppLoadingScreen() {
  useLayoutEffect(() => appLoading.hold(), []);

  return (
    <View flex={1} backgroundColor="$background" testID="AppLoadingScreen" />
  );
}

/**
 * For a screen that shows `SatoFlower` in the middle of the window: launch
 * leaves its flower there and fades the rest of the screen in around it.
 */
export function useKeepLoadingFlower() {
  useLayoutEffect(() => appLoading.keepFlower(), []);
}

/**
 * Keeps the native splash's flower in place for as long as any
 * `AppLoadingScreen` is mounted. A long wait has the brush redraw it, and the
 * brush runs dry before the app appears. It sits above the app so it carries
 * on from each loading screen to the next, and runs on the UI thread so it
 * keeps moving while the JS thread is busy starting sync.
 */
export function AppLoadingOverlay() {
  const { phase, wait, keepsFlower } = useSyncExternalStore(
    appLoading.subscribe,
    appLoading.getState
  );

  if (phase === 'hidden') {
    return null;
  }

  return (
    <LoadingFlower
      key={wait}
      followsSplash={wait === 1}
      leaving={phase === 'leaving'}
      keepsFlower={keepsFlower}
    />
  );
}

function LoadingFlower({
  followsSplash,
  leaving,
  keepsFlower,
}: {
  followsSplash: boolean;
  leaving: boolean;
  keepsFlower: boolean;
}) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const shown = useSharedValue(followsSplash ? 1 : 0);
  const tracing = useSharedValue(-1);
  const leftMs = useSharedValue(0);

  useEffect(() => {
    shown.value = withDelay(SHOW_DELAY_MS, withTiming(1, { duration: 0 }));
    if (reduceMotion) {
      return;
    }
    const tracings = BRUSH_FLOWER_TRACINGS.length;
    tracing.value = withDelay(
      STILL_MS,
      withSequence(
        withTiming(0, { duration: 0 }),
        withRepeat(
          withTiming(tracings, {
            duration: tracings * TRACING_MS,
            easing: Easing.linear,
          }),
          -1
        )
      )
    );
  }, [reduceMotion, shown, tracing]);

  useEffect(() => {
    if (!leaving) {
      return;
    }
    cancelAnimation(shown);
    cancelAnimation(tracing);
    if (keepsFlower) {
      tracing.value = -1;
    }
    leftMs.value = withTiming(LEAVE_MS, {
      duration: LEAVE_MS,
      easing: Easing.linear,
    });
  }, [keepsFlower, leaving, leftMs, shown, tracing]);

  const dryness = useDerivedValue(() =>
    interpolate(leftMs.value, [0, 500], [0, 1], 'clamp')
  );
  const stillStyle = useAnimatedStyle(() => {
    if (tracing.value >= 0) {
      return { opacity: 0 };
    }
    if (keepsFlower) {
      return { opacity: shown.value };
    }
    return {
      opacity:
        shown.value * interpolate(leftMs.value, [0, 130], [1, 0], 'clamp'),
    };
  });
  // The flower is gone before the app shows through, so the two never overlap.
  const pageStyle = useAnimatedStyle(() => {
    const [from, to] = keepsFlower
      ? [0, 350]
      : tracing.value >= 0
        ? [430, LEAVE_MS]
        : [120, 300];
    return { opacity: interpolate(leftMs.value, [from, to], [1, 0], 'clamp') };
  });

  return (
    <View
      // Without its own native view from the start, changing `pointerEvents`
      // gives it one and moves the canvas into it, and Skia drops what it was
      // drawing when its view moves.
      collapsable={false}
      style={StyleSheet.absoluteFill}
      pointerEvents={leaving ? 'none' : 'auto'}
      testID="AppLoadingOverlay"
    >
      <Animated.View style={[StyleSheet.absoluteFill, pageStyle]}>
        <View flex={1} backgroundColor="$background" />
      </Animated.View>
      <View
        style={StyleSheet.absoluteFill}
        alignItems="center"
        justifyContent="center"
      >
        <BrushFlower
          color={theme.primaryText.val}
          tracing={tracing}
          dryness={dryness}
        />
      </View>
      <Animated.View style={[StyleSheet.absoluteFill, stillStyle]}>
        <View flex={1} alignItems="center" justifyContent="center">
          <SatoFlower />
        </View>
      </Animated.View>
    </View>
  );
}
